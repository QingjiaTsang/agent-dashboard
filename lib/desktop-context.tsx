"use client";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { atom, useAtomValue, useStore } from "jotai";
import { useChat } from "@ai-sdk/react";
import { selectedSessionAtom } from "./events/store";
import {
  Workspace,
  sessionsAtom,
  workspaceReadyAtom,
  type SessionRuntime,
} from "./sessions/workspace";

const WorkspaceContext = createContext<Workspace | null>(null);

export function DesktopProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  const [workspace] = useState(() => new Workspace(store));
  const ready = useAtomValue(workspaceReadyAtom);
  useEffect(() => {
    workspace.initialize();
    window.addEventListener("pagehide", workspace.pageExit);
    document.addEventListener("visibilitychange", workspace.markViewed);
    return () => {
      workspace.history.suspend();
      window.removeEventListener("pagehide", workspace.pageExit);
      document.removeEventListener("visibilitychange", workspace.markViewed);
    };
  }, [workspace]);
  useEffect(() => {
    if (ready) workspace.markViewed();
  }, [ready, workspace]);
  return (
    <WorkspaceContext value={workspace}>
      <HistoryObservers />
      {ready ? (
        children
      ) : (
        <p role="status" className="p-6 text-sm text-zinc-500">
          Opening your workspace…
        </p>
      )}
    </WorkspaceContext>
  );
}

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("DesktopProvider is required.");
  return value;
}

export function useSessionRuntime() {
  const workspace = useWorkspace();
  const sessionId = useAtomValue(selectedSessionAtom);
  const runtime = sessionId ? workspace.runtimes.get(sessionId) : undefined;
  if (!runtime || !sessionId)
    throw new Error("An active session view is required.");
  return { workspace, sessionId, runtime };
}

export function useSessionMeta(sessionId: string) {
  return useAtomValue(
    useMemo(() => atom((get) => get(sessionsAtom)[sessionId]), [sessionId]),
  );
}

export function useWorkspaceDesktop() {
  const { sessionId, runtime } = useSessionRuntime();
  const state = useAtomValue(runtime.desktop.state);
  const revision = useAtomValue(runtime.desktop.revision);
  return {
    sessionId,
    desktop: {
      ...state,
      revision,
      prepare: runtime.desktop.prepare,
      end: runtime.desktop.end,
      cleanupRequired: runtime.desktop.cleanupRequired,
    },
  };
}

function HistoryObservers() {
  const workspace = useWorkspace();
  const sessions = useAtomValue(sessionsAtom);
  return Object.keys(sessions).map((id) => {
    const runtime = workspace.runtimes.get(id);
    return runtime ? (
      <HistoryObserver key={id} workspace={workspace} runtime={runtime} />
    ) : null;
  });
}
function HistoryObserver({
  workspace,
  runtime,
}: {
  workspace: Workspace;
  runtime: SessionRuntime;
}) {
  const { messages } = useChat({ chat: runtime.chat });
  const draft = useAtomValue(runtime.draft);
  useEffect(() => workspace.history.schedule(), [workspace, messages, draft]);
  return null;
}
