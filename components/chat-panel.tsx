"use client";
import { useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useStore } from "jotai";
import { EventDebug } from "@/components/event-debug";
import {
  agentEventSchema,
  imageResourceSchema,
  messageMetadataSchema,
} from "@/lib/events/schema";
import {
  beginRunAtom,
  beginOperationAtom,
  finishRunAtom,
  ingestEventAtom,
} from "@/lib/events/store";
import { PreviewMessage } from "@/components/message";
import { Input } from "@/components/input";
import { Button } from "@/components/ui/button";
import { MessageSquare, ArrowUpRight } from "lucide-react";
import { useScrollToBottom } from "@/lib/use-scroll-to-bottom";
import { useWorkspaceDesktop, taskBusyAtom } from "@/lib/desktop-context";
import { responseError } from "@/lib/desktop";
import type { AgentUIMessage } from "@/lib/ai/types";

const transport = new DefaultChatTransport<AgentUIMessage>({
  api: "/api/chat",
  fetch: async (input, init) => {
    const response = await fetch(input, init);
    if (!response.ok)
      throw await responseError(
        response,
        "The model request failed. Please retry.",
      );
    return response;
  },
});

export function ChatPanel() {
  const store = useStore();
  const { sessionId, desktop } = useWorkspaceDesktop();
  const activeRun = useRef<string | null>(null);
  const [input, setInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);
  const manualStop = useRef(false);
  const submittingRef = useRef(false);
  const attempt = useRef(0);
  const [containerRef, endRef] = useScrollToBottom();
  const { messages, sendMessage, status, stop, error, clearError } =
    useChat<AgentUIMessage>({
      transport,
      messageMetadataSchema,
      dataPartSchemas: { event: agentEventSchema, image: imageResourceSchema },
      onData: (part) => {
        if (part.type === "data-event")
          store.set(ingestEventAtom, { kind: "event", data: part.data });
        if (part.type === "data-image")
          store.set(ingestEventAtom, { kind: "image", data: part.data });
      },
      onError: () => {
        if (!manualStop.current && activeRun.current)
          store.set(finishRunAtom, {
            runId: activeRun.current,
            outcome: "failed",
          });
      },
      onFinish: ({ message, isAbort, isError, isDisconnect }) => {
        if (manualStop.current) return;
        const runId = message.metadata?.runId ?? activeRun.current;
        if (!runId || runId !== activeRun.current) return;
        const failedTool = message.parts.some(
          (part) =>
            (part.type === "tool-computer" || part.type === "tool-bash") &&
            part.state === "output-error",
        );
        const hasOperations = message.parts.some(
          (part) => part.type === "tool-computer" || part.type === "tool-bash",
        );
        store.set(finishRunAtom, {
          runId,
          outcome:
            failedTool || isAbort || isError || isDisconnect
              ? "failed"
              : "completed",
        });
        if (
          failedTool ||
          isAbort ||
          isDisconnect ||
          (isError && hasOperations)
        ) {
          setRecoveryMessage(
            "The task ended with an uncertain outcome. The affected desktop is being ended; your next task will start a new desktop.",
          );
          void desktop.end();
        }
      },
    });
  const busy =
    stopping ||
    submitting ||
    status === "submitted" ||
    status === "streaming" ||
    desktop.phase === "preparing" ||
    desktop.phase === "stopping";

  const submit = async (text: string) => {
    if (
      !text.trim() ||
      stopping ||
      submittingRef.current ||
      status === "submitted" ||
      status === "streaming" ||
      desktop.phase === "stopping"
    )
      return;
    store.set(taskBusyAtom, true);
    submittingRef.current = true;
    setSubmitting(true);
    setStopped(false);
    setRecoveryMessage(null);
    clearError();
    const run = ++attempt.current;
    const runId = crypto.randomUUID();
    activeRun.current = runId;
    store.set(beginRunAtom, { sessionId, runId });
    try {
      const connection = await desktop.prepare("task", runId);
      if (run !== attempt.current) return;
      setInput((draft) => (draft === text ? "" : draft));
      const context = store.set(beginOperationAtom, { sessionId, runId });
      await sendMessage(
        { text },
        { body: { token: connection.token, context } },
      );
    } catch {
      store.set(finishRunAtom, { runId, outcome: "failed" });
      // Desktop failures are displayed by useDesktop; the draft remains available.
    } finally {
      store.set(finishRunAtom, { runId, outcome: "completed" });
      if (run === attempt.current) {
        submittingRef.current = false;
        setSubmitting(false);
        store.set(taskBusyAtom, false);
      }
    }
  };

  const stopTask = async () => {
    store.set(taskBusyAtom, true);
    setStopping(true);
    attempt.current++;
    submittingRef.current = false;
    setSubmitting(false);
    setStopped(true);
    manualStop.current = true;
    if (activeRun.current)
      store.set(finishRunAtom, {
        runId: activeRun.current,
        outcome: "cancelled",
      });
    activeRun.current = null;
    try {
      await stop();
      await desktop.end();
    } finally {
      manualStop.current = false;
      setStopping(false);
      store.set(taskBusyAtom, false);
    }
  };

  return (
    <section
      aria-label="Chat"
      className="flex h-full min-w-0 flex-col bg-white"
    >
      <div className="flex h-14 shrink-0 items-center justify-between border-b px-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <MessageSquare className="size-4 text-zinc-500" />
          Conversation
        </h2>
        <span className="text-xs text-zinc-500">Computer Use</span>
      </div>
      <div
        ref={containerRef}
        className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4"
      >
        {!messages.length && (
          <div className="mx-auto max-w-md py-8 lg:py-14">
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
      {desktop.error && (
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
          <p>{error.message}</p>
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
        </div>
      )}
      {recoveryMessage && (
        <p role="status" className="px-4 text-sm text-amber-700">
          {recoveryMessage}
        </p>
      )}
      {stopped && (
        <p role="status" className="px-4 text-sm text-amber-700">
          Task stopped. Completed actions are not undone; remote cleanup may
          take time.
        </p>
      )}
      <EventDebug />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit(input);
        }}
        className="p-4"
      >
        <Input
          input={input}
          handleInputChange={(event) => setInput(event.target.value)}
          busy={busy}
          stopping={stopping || desktop.phase === "stopping"}
          stop={() => void stopTask()}
        />
      </form>
    </section>
  );
}
