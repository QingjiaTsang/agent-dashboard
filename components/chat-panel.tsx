"use client";
import { useChat } from "@ai-sdk/react";
import { useAtom, useAtomValue } from "jotai";
import { MessageSquare, ArrowUpRight } from "lucide-react";
import { EventDebug } from "@/components/event-debug";
import { PreviewMessage } from "@/components/message";
import { Input } from "@/components/input";
import { Button } from "@/components/ui/button";
import { useScrollToBottom } from "@/lib/use-scroll-to-bottom";
import {
  useWorkspaceDesktop,
  useSessionRuntime,
  useSessionMeta,
} from "@/lib/desktop-context";
import { capacityAtom } from "@/lib/sessions/workspace";

export function ChatPanel() {
  const { workspace, sessionId, runtime } = useSessionRuntime();
  const meta = useSessionMeta(sessionId);
  const [input, setInput] = useAtom(runtime.draft);
  const { desktop } = useWorkspaceDesktop();
  const capacity = useAtomValue(capacityAtom);
  const { messages, status, clearError } = useChat({ chat: runtime.chat });
  const [containerRef, endRef] = useScrollToBottom(
    sessionId,
    workspace.viewLatest,
  );
  const stopping = meta?.phase === "stopping";
  const busy =
    meta?.phase === "running" ||
    stopping ||
    desktop.phase === "preparing" ||
    desktop.phase === "stopping";
  const blocked = !!capacity && capacity.sessionId !== sessionId;
  const error = meta?.error;
  const submit = (text: string) => workspace.submit(sessionId, text);
  const stopTask = () => workspace.stop(sessionId);
  return (
    <section
      aria-label="Chat"
      id="workspace-chat"
      className="flex h-full min-w-0 flex-col bg-white"
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-4 compact:h-11 [@media(height<500px)]:hidden">
        <h2
          id="workspace-chat-heading"
          tabIndex={-1}
          className="flex items-center gap-2 text-sm font-semibold outline-none"
        >
          <MessageSquare className="size-4 text-zinc-500" />
          Conversation
        </h2>
        <span className="text-xs text-zinc-500">Computer Use</span>
      </div>
      <div
        ref={containerRef}
        className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4 [overflow-wrap:anywhere]"
      >
        {!messages.length && (
          <div className="mx-auto max-w-md py-4 sm:py-8 lg:py-14">
            <span className="mb-5 inline-flex size-11 items-center justify-center rounded-xl bg-orange-50 text-orange-700">
              <MessageSquare className="size-5" />
            </span>
            <h1 className="text-2xl font-semibold tracking-tight">
              A task. A desktop.
              <br />
              Every step, in view.
            </h1>
            <p className="mt-3 text-sm leading-6 text-zinc-500">
              Ask the agent to work in a browser. Follow its actions here and
              inspect the results alongside the live desktop.
            </p>
            <div className="mt-7 space-y-2">
              {[
                "What's the weather in Dubai?",
                "Take a screenshot of the desktop",
              ].map((text) => (
                <button
                  key={text}
                  type="button"
                  disabled={busy}
                  onClick={() => setInput(text)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-3 text-left text-sm transition-colors hover:bg-zinc-50 disabled:opacity-50"
                >
                  {text}
                  <ArrowUpRight className="size-4 shrink-0 text-zinc-400" />
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((message) => (
          <PreviewMessage
            key={message.id}
            message={message}
            status={message.id === messages.at(-1)?.id ? status : "ready"}
          />
        ))}
        <div ref={endRef} />
      </div>
      {desktop.error && desktop.error !== error && (
        <p
          role="alert"
          className="mx-4 rounded border border-red-200 p-3 text-sm text-red-700"
        >
          {desktop.error}
        </p>
      )}
      {error && (
        <div
          role="alert"
          className="mx-4 rounded border border-red-200 p-3 text-sm text-red-700"
        >
          <p>{error}</p>
          {!!messages.length && (
            <Button
              variant="outline"
              className="mt-2"
              onClick={() => {
                clearError();
                setInput(
                  messages
                    .filter((message) => message.role === "user")
                    .at(-1)
                    ?.parts.filter((part) => part.type === "text")
                    .map((part) => part.text)
                    .join("\n") ?? "",
                );
              }}
            >
              Edit and retry
            </Button>
          )}
        </div>
      )}
      {meta?.notice && (
        <p role="status" className="px-4 text-sm text-amber-700">
          {meta.notice}
        </p>
      )}
      {blocked && (
        <p
          role="status"
          className="mx-4 rounded border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"
        >
          Another session is running. You can read history and edit your draft
          while it finishes.{" "}
          {workspace.runtimes.has(capacity.sessionId) ? (
            <button
              type="button"
              className="underline"
              onClick={() => workspace.select(capacity.sessionId)}
            >
              View running session
            </button>
          ) : (
            "Its desktop cleanup is finishing."
          )}
        </p>
      )}
      <EventDebug />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit(input);
        }}
        className="shrink-0 p-3 sm:p-4 [@media(height<500px)]:py-2"
      >
        <Input
          input={input}
          handleInputChange={(event) => setInput(event.target.value)}
          busy={busy}
          blocked={blocked}
          stopping={stopping || desktop.phase === "stopping"}
          stop={() => void stopTask()}
        />
      </form>
    </section>
  );
}
