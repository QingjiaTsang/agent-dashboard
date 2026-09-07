"use client";
import { useEffect, useRef, useState } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { AlertCircle, History, Loader2, Plus, Trash2, X } from "lucide-react";
import { useWorkspace } from "@/lib/desktop-context";
import { selectedSessionAtom } from "@/lib/events/store";
import { cleanupWarningAtom, sessionsAtom } from "@/lib/sessions/workspace";
import { storageStateAtom } from "@/lib/sessions/storage";
import { cn } from "@/lib/utils";
import { workspaceViewAtom } from "@/lib/workspace-view";

export function SessionNavigation() {
  const workspace = useWorkspace();
  const sessions = useAtomValue(sessionsAtom);
  const selected = useAtomValue(selectedSessionAtom);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const setView = useSetAtom(workspaceViewAtom);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  const unseen = Object.values(sessions).filter(
    (session) => session.unseen,
  ).length;
  return (
    <>
      <button
        type="button"
        aria-label="Sessions"
        aria-expanded={open}
        aria-controls="session-navigation"
        onClick={() => setOpen(!open)}
        className="flex min-h-11 shrink-0 items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs hover:bg-zinc-50"
      >
        <History className="size-4" />
        <span>Sessions</span>
        {unseen > 0 && (
          <span
            aria-label={`${unseen} new results`}
            className="size-2 rounded-full bg-blue-500"
          />
        )}
      </button>
      <dialog
        ref={dialog}
        aria-label="Session navigation"
        onCancel={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-transparent p-0 text-zinc-900 backdrop:bg-zinc-950/30"
      >
        <nav
          id="session-navigation"
          aria-label="Sessions"
          className="flex h-full w-80 max-w-[calc(100vw-2rem)] flex-col border-r bg-zinc-50 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 border-b p-3">
            <button
              type="button"
              onClick={() => {
                workspace.create();
                setView("chat");
                setOpen(false);
              }}
              className="flex min-h-11 flex-1 items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs font-medium hover:bg-zinc-100"
            >
              <Plus className="size-4" />
              New session
            </button>
            <button
              type="button"
              aria-label="Close sessions"
              onClick={() => setOpen(false)}
              className="flex size-11 items-center justify-center rounded hover:bg-zinc-200"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            <p className="px-2 py-2 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
              Conversations
            </p>
            <ul className="space-y-1">
              {Object.values(sessions)
                .sort((a, b) => b.createdAt - a.createdAt)
                .map((session) => (
                  <li
                    key={session.id}
                    className={cn(
                      "flex items-center rounded-lg",
                      selected === session.id
                        ? "border bg-white shadow-sm"
                        : "border border-transparent hover:bg-zinc-100",
                    )}
                  >
                    <button
                      type="button"
                      aria-label={`Open session ${session.title}`}
                      aria-current={
                        selected === session.id ? "page" : undefined
                      }
                      onClick={() => {
                        workspace.select(session.id);
                        setView("chat");
                        setOpen(false);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 p-3 text-left text-xs"
                    >
                      {session.phase === "running" ||
                      session.phase === "stopping" ? (
                        <span role="img" aria-label="Task running">
                          <Loader2 className="size-3.5 animate-spin" />
                        </span>
                      ) : session.phase === "failed" ||
                        session.phase === "interrupted" ? (
                        <span
                          role="img"
                          aria-label={session.error ?? "Task interrupted"}
                        >
                          <AlertCircle className="size-3.5 text-red-600" />
                        </span>
                      ) : session.unseen ? (
                        <span
                          role="img"
                          aria-label="New result"
                          className="size-2 shrink-0 rounded-full bg-blue-500"
                        />
                      ) : null}
                      <span className="truncate">{session.title}</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete session ${session.title}`}
                      onClick={() => {
                        const running =
                          session.phase === "running" ||
                          session.phase === "stopping";
                        if (
                          window.confirm(
                            running
                              ? `Stop and delete “${session.title}”? Its task will be cancelled and saved history removed. Remote cleanup may take time.`
                              : `Delete “${session.title}” and its history? This cannot be undone.`,
                          )
                        )
                          workspace.remove(session.id);
                      }}
                      className="mr-1 flex size-11 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                ))}
            </ul>
          </div>
          <p className="border-t p-4 text-[11px] leading-5 text-zinc-500">
            One task at a time. Switch sessions freely while the active task
            runs.
          </p>
        </nav>
      </dialog>
    </>
  );
}

export function WorkspaceWarning() {
  const warning = useAtomValue(cleanupWarningAtom);
  return warning ? (
    <p
      role="alert"
      className="shrink-0 border-b border-amber-200 bg-amber-50 px-5 py-2 text-xs leading-5 text-amber-900"
    >
      {warning}
    </p>
  ) : null;
}

export function StorageNotice() {
  const workspace = useWorkspace();
  const storage = useAtomValue(storageStateAtom);
  if (storage.status === "saved" || storage.status === "saving")
    return (
      <span className="sr-only">
        {storage.status === "saved"
          ? "History saved locally"
          : "Saving history"}
      </span>
    );
  return (
    <div
      role="alert"
      className="shrink-0 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs leading-5 text-amber-900"
    >
      <p>{storage.message}</p>
      <div className="mt-1 flex flex-wrap gap-4">
        {storage.status === "blocked" ? (
          <button
            type="button"
            className="font-medium underline"
            onClick={() => {
              if (
                window.confirm(
                  "Replace unreadable saved data with the current workspace? The original saved data will be overwritten. This cannot be undone.",
                )
              )
                workspace.history.replaceUnreadable();
            }}
          >
            Replace unreadable history
          </button>
        ) : (
          <button
            type="button"
            className="font-medium underline"
            onClick={workspace.history.flush}
          >
            Retry saving
          </button>
        )}
        <span>Use Sessions to delete selected history.</span>
      </div>
    </div>
  );
}
