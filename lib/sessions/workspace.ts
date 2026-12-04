import { Chat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { atom, type createStore } from "jotai";
import {
  agentEventSchema,
  imageResourceSchema,
  messageMetadataSchema,
} from "@/lib/events/schema";
import {
  beginRunAtom,
  beginOperationAtom,
  finishRunAtom,
  imagesAtom,
  ingestEventAtom,
  removeSessionEventsAtom,
  selectedEventAtom,
  selectedSessionAtom,
} from "@/lib/events/store";
import { responseError } from "@/lib/desktop";
import type { AgentUIMessage } from "@/lib/ai/types";
import { SessionDesktop } from "./desktop";
import { HistoryStorage } from "./storage";
import { messagesForModel } from "./messages";

type Store = ReturnType<typeof createStore>;
export type SessionMeta = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  phase:
    | "idle"
    | "running"
    | "stopping"
    | "completed"
    | "failed"
    | "cancelled"
    | "interrupted";
  unseen: boolean;
  error: string | null;
  notice: string | null;
};
export const sessionsAtom = atom<Record<string, SessionMeta>>({});
export const capacityAtom = atom<{ sessionId: string; runId: string } | null>(
  null,
);
export const cleanupWarningAtom = atom<string | null>(null);
export const workspaceReadyAtom = atom(false);

type ActiveRun = {
  id: string;
  stopped: boolean;
  failed: boolean;
  requiresCleanup: boolean;
  error: string | null;
};
export type SessionRuntime = {
  chat: Chat<AgentUIMessage>;
  desktop: SessionDesktop;
  draft: ReturnType<typeof atom<string>>;
  active: ActiveRun | null;
  lastDesktopId: string | null;
};

export class Workspace {
  readonly runtimes = new Map<string, SessionRuntime>();
  private initialized = false;
  private viewingSessionId: string | null = null;
  readonly history: HistoryStorage;
  constructor(readonly store: Store) {
    this.history = new HistoryStorage(this, store, {
      getItem: (key) => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
    });
  }

  initialize() {
    if (!this.initialized) {
      this.initialized = true;
      if (!this.history.restore()) this.create();
      this.store.set(workspaceReadyAtom, true);
    }
    this.history.start();
  }

  create = () => {
    const id = crypto.randomUUID();
    const now = Date.now();
    this.attach(
      {
        id,
        title: "New session",
        createdAt: now,
        updatedAt: now,
        phase: "idle",
        unseen: false,
        error: null,
        notice: null,
      },
      [],
    );
    this.select(id);
    return id;
  };

  attach(meta: SessionMeta, messages: AgentUIMessage[], draft = "") {
    const id = meta.id;
    const runtime: SessionRuntime = {
      active: null,
      lastDesktopId: null,
      draft: atom(draft),
      desktop: new SessionDesktop(
        this.store,
        id,
        () => {
          if (runtime.active)
            void this.stop(
              id,
              "The desktop lease expired. This task cannot continue; start a new task on a fresh desktop.",
            );
        },
        (message) => this.store.set(cleanupWarningAtom, message),
      ),
      chat: new Chat<AgentUIMessage>({
        id,
        messages,
        transport: new DefaultChatTransport<AgentUIMessage>({
          api: "/api/chat",
          prepareSendMessagesRequest: ({ messages, body }) => ({
            body: {
              ...body,
              messages: messagesForModel(
                messages,
                id,
                this.store.get(imagesAtom),
              ),
            },
          }),
          fetch: async (input, init) => {
            const response = await fetch(input, init);
            if (!response.ok)
              throw await responseError(
                response,
                "The model request failed. Please retry.",
              );
            return response;
          },
        }),
        messageMetadataSchema,
        dataPartSchemas: {
          event: agentEventSchema,
          image: imageResourceSchema,
        },
        onData: (part) => {
          if (
            !this.runtimes.has(id) ||
            !runtime.active ||
            runtime.active.stopped
          )
            return;
          if (part.type === "data-event")
            this.store.set(ingestEventAtom, { kind: "event", data: part.data });
          if (part.type === "data-image")
            this.store.set(ingestEventAtom, { kind: "image", data: part.data });
        },
        onError: (error) => {
          if (runtime.active) {
            runtime.active.failed = true;
            runtime.active.error = error.message;
          }
        },
        onFinish: ({ message, isAbort, isDisconnect, isError }) => {
          const run = runtime.active;
          if (
            !run ||
            run.stopped ||
            (isAbort && !message.metadata) ||
            (message.metadata && message.metadata.runId !== run.id)
          )
            return;
          const failedTool = message.parts.some(
            (part) =>
              (part.type === "tool-computer" || part.type === "tool-bash") &&
              part.state === "output-error",
          );
          run.requiresCleanup =
            failedTool ||
            isAbort ||
            isDisconnect ||
            (isError &&
              message.parts.some(
                (part) =>
                  part.type === "tool-computer" || part.type === "tool-bash",
              ));
          if (failedTool || isAbort || isDisconnect || isError) {
            run.failed = true;
            run.error ??= failedTool
              ? "A tool failed. Review its result before retrying."
              : "The task ended without a confirmed result. Please review partial output before retrying.";
          }
        },
      }),
    };
    this.runtimes.set(id, runtime);
    this.store.set(sessionsAtom, {
      ...this.store.get(sessionsAtom),
      [id]: meta,
    });
    return runtime;
  }

  select = (id: string) => {
    if (!this.runtimes.has(id)) return;
    this.viewingSessionId = null;
    this.store.set(selectedSessionAtom, id);
    this.store.set(selectedEventAtom, null);
    this.markViewed();
    this.history.flush();
  };

  viewLatest = (id: string, atBottom: boolean) => {
    if (this.store.get(selectedSessionAtom) !== id) return;
    this.viewingSessionId = atBottom ? id : null;
    this.markViewed();
  };

  markViewed = () => {
    const id = this.store.get(selectedSessionAtom);
    if (
      id &&
      this.viewingSessionId === id &&
      document.visibilityState === "visible" &&
      this.store.get(sessionsAtom)[id]?.unseen
    ) {
      this.patch(id, { unseen: false });
      this.history.flush();
    }
  };

  private patch(id: string, update: Partial<SessionMeta>) {
    const sessions = this.store.get(sessionsAtom);
    if (sessions[id])
      this.store.set(sessionsAtom, {
        ...sessions,
        [id]: { ...sessions[id], ...update },
      });
  }

  submit = async (id: string, text: string) => {
    const runtime = this.runtimes.get(id);
    if (
      !runtime ||
      !text.trim() ||
      runtime.active ||
      this.store.get(capacityAtom)
    )
      return;
    if (this.store.get(runtime.desktop.state).phase === "stopping") return;
    const run: ActiveRun = {
      id: crypto.randomUUID(),
      stopped: false,
      failed: false,
      requiresCleanup: false,
      error: null,
    };
    runtime.active = run;
    this.store.set(capacityAtom, { sessionId: id, runId: run.id });
    this.store.set(beginRunAtom, { sessionId: id, runId: run.id });
    this.patch(id, {
      phase: "running",
      error: null,
      notice: null,
      unseen: false,
    });
    this.history.flush();
    runtime.chat.clearError();
    try {
      const connection = await runtime.desktop.prepare("task", run.id);
      if (run.stopped || !this.runtimes.has(id)) return;
      const firstMessage = runtime.chat.messages.length === 0;
      const freshDesktop =
        !firstMessage && runtime.lastDesktopId !== connection.id;
      runtime.lastDesktopId = connection.id;
      if (firstMessage)
        this.patch(id, {
          title: text.trim().replace(/\s+/g, " ").slice(0, 60),
        });
      if (freshDesktop)
        this.patch(id, {
          notice:
            "This task uses a fresh desktop. Earlier captures and browser state belong to the previous environment.",
        });
      if (this.store.get(runtime.draft) === text)
        this.store.set(runtime.draft, "");
      const context = this.store.set(beginOperationAtom, {
        sessionId: id,
        runId: run.id,
      });
      const sending = runtime.chat.sendMessage(
        { text, metadata: { sessionId: id, runId: run.id } },
        { body: { token: connection.token, context, freshDesktop } },
      );
      this.history.flush();
      await sending;
      if (run.stopped || !this.runtimes.has(id)) return;
      if (run.requiresCleanup) {
        this.patch(id, {
          notice:
            "The task ended after a tool failure or interruption. The affected desktop is being ended; your next task will start a new desktop.",
        });
        await runtime.desktop.end();
      }
    } catch (error) {
      run.failed = true;
      run.error =
        error instanceof Error
          ? error.message
          : "The task could not start. Please retry.";
    } finally {
      if (!run.stopped)
        this.finish(id, runtime, run, run.failed ? "failed" : "completed");
    }
  };

  private finish(
    id: string,
    runtime: SessionRuntime,
    run: ActiveRun,
    outcome: "completed" | "failed" | "cancelled",
  ) {
    this.store.set(finishRunAtom, { runId: run.id, outcome });
    if (runtime.active !== run) return;
    runtime.active = null;
    if (this.store.get(capacityAtom)?.runId === run.id)
      this.store.set(capacityAtom, null);
    this.patch(id, {
      phase: outcome,
      error: outcome === "failed" ? run.error : null,
      updatedAt: Date.now(),
      unseen:
        outcome === "completed" &&
        (this.store.get(selectedSessionAtom) !== id ||
          this.viewingSessionId !== id ||
          document.visibilityState !== "visible"),
    });
    this.history.flush();
  }

  stop = async (id: string, reason?: string) => {
    const runtime = this.runtimes.get(id);
    if (!runtime) return;
    const run = runtime.active;
    if (run?.stopped) return;
    if (run) {
      run.stopped = true;
      if (reason) run.error = reason;
      this.store.set(finishRunAtom, {
        runId: run.id,
        outcome: reason ? "failed" : "cancelled",
      });
    }
    this.patch(id, {
      phase: "stopping",
      notice:
        reason ??
        "Task stopped. Completed actions are not undone; remote cleanup may take time.",
    });
    await runtime.chat.stop();
    await runtime.desktop.end();
    if (run) this.finish(id, runtime, run, reason ? "failed" : "cancelled");
    else this.patch(id, { phase: "idle" });
  };

  remove = (id: string) => {
    const runtime = this.runtimes.get(id);
    if (!runtime) return;
    void this.stop(id);
    runtime.desktop.markDeleted();
    this.runtimes.delete(id);
    this.store.set(removeSessionEventsAtom, id);
    const sessions = { ...this.store.get(sessionsAtom) };
    delete sessions[id];
    this.store.set(sessionsAtom, sessions);
    if (this.store.get(selectedSessionAtom) === id) {
      const next = Object.keys(sessions)[0];
      if (next) this.select(next);
      else this.create();
    }
    this.history.deleted();
  };

  pageExit = () => {
    for (const [id, runtime] of this.runtimes) {
      const run = runtime.active;
      if (run) {
        run.stopped = true;
        runtime.active = null;
        this.store.set(finishRunAtom, { runId: run.id, outcome: "failed" });
        this.patch(id, {
          phase: "interrupted",
          error:
            "This task was interrupted by a page reload. It will not resume automatically.",
          updatedAt: Date.now(),
        });
      }
      void runtime.chat.stop();
      runtime.desktop.pageExit();
    }
    this.store.set(capacityAtom, null);
    this.history.flush();
  };
}
