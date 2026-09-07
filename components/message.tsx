"use client";
import { useMemo } from "react";
import { atom, useAtomValue, useSetAtom } from "jotai";
import type { ChatStatus } from "ai";
import type { AgentUIMessage } from "@/lib/ai/types";
import {
  imagesAtom,
  selectedEventAtom,
  toolEventAtom,
} from "@/lib/events/store";
import { EventDuration } from "./event-duration";
import { Streamdown } from "streamdown";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { inspectEventAtom } from "@/lib/workspace-view";

type ToolPart = Extract<
  AgentUIMessage["parts"][number],
  { type: "tool-computer" | "tool-bash" }
>;

function ToolCard({
  part,
  running,
  metadata,
}: {
  part: ToolPart;
  running: boolean;
  metadata: AgentUIMessage["metadata"];
}) {
  const event = useAtomValue(
    useMemo(
      () => toolEventAtom(metadata?.runId, part.toolCallId),
      [metadata?.runId, part.toolCallId],
    ),
  );
  const select = useSetAtom(inspectEventAtom);
  const selectedId = useAtomValue(selectedEventAtom);
  const output =
    part.type === "tool-computer" &&
    part.state === "output-available" &&
    part.output.type === "image"
      ? part.output
      : undefined;
  const image = useAtomValue(
    useMemo(
      () =>
        atom((get) => {
          const resource = output?.imageId
            ? get(imagesAtom)[output.imageId]
            : undefined;
          return resource?.sessionId === metadata?.sessionId &&
            resource?.runId === metadata?.runId
            ? resource
            : undefined;
        }),
      [output?.imageId, metadata?.sessionId, metadata?.runId],
    ),
  );
  const label =
    part.type === "tool-computer"
      ? (part.input?.action ?? "Computer action")
      : "Bash";
  const state = event
    ? event.status === "complete"
      ? "Complete"
      : event.status === "error"
        ? "Failed"
        : "Running"
    : part.state === "output-error"
      ? "Failed"
      : part.state === "output-available"
        ? "Complete"
        : running
          ? "Running"
          : "Interrupted";
  const failure =
    event?.error?.message ??
    (part.state === "output-error" ? part.errorText : undefined);
  return (
    <div
      className={cn(
        "rounded-lg border bg-zinc-50 p-3 text-sm",
        event?.id === selectedId && "border-orange-300 ring-1 ring-orange-100",
      )}
      aria-label={`${label}: ${state}`}
    >
      <div className="flex items-center justify-between gap-3 font-medium">
        <button
          type="button"
          disabled={!event}
          aria-pressed={event?.id === selectedId}
          onClick={() => event && select(event.id)}
          aria-label={`Inspect ${label} event`}
          className="min-h-11 min-w-0 rounded text-left underline-offset-4 enabled:underline focus-visible:ring-2 [overflow-wrap:anywhere]"
        >
          {label}
        </button>
        <span className="flex items-center gap-2">
          {state === "Running" && <Loader2 className="h-4 w-4 animate-spin" />}
          {state}
        </span>
      </div>
      {event && (
        <p className="mt-1 text-xs text-zinc-600">
          <EventDuration event={event} />
        </p>
      )}
      {part.type === "tool-computer" && part.input?.coordinate && (
        <p>Coordinates: {part.input.coordinate.join(", ")}</p>
      )}
      {part.type === "tool-computer" && part.input?.text && (
        <p className="whitespace-pre-wrap break-words">{part.input.text}</p>
      )}
      {part.type === "tool-bash" && part.input?.command && (
        <pre className="overflow-auto whitespace-pre-wrap">
          {part.input.command}
        </pre>
      )}
      {failure && (
        <p role="alert" className="mt-2 text-red-700">
          {failure}
        </p>
      )}
      {output && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`data:image/png;base64,${image?.data ?? output.data}`}
          alt="Desktop screenshot"
          className="mt-2 max-h-44 w-full rounded border object-contain"
        />
      )}
      {part.type === "tool-computer" &&
        part.state === "output-available" &&
        part.output.type === "text" && <p>{part.output.text}</p>}
      {part.type === "tool-bash" && part.state === "output-available" && (
        <pre className="mt-2 overflow-auto whitespace-pre-wrap">
          {part.output.stdout}
          {part.output.stderr}
        </pre>
      )}
      {event?.type === "bash" && event.status === "error" && (
        <pre className="mt-2 overflow-auto whitespace-pre-wrap">
          {event.payload.stdout}
          {event.payload.stderr}
        </pre>
      )}
    </div>
  );
}

export function PreviewMessage({
  message,
  status,
}: {
  message: AgentUIMessage;
  status: ChatStatus;
}) {
  const running = status === "submitted" || status === "streaming";
  return (
    <div
      className="min-w-0 space-y-3 [overflow-wrap:anywhere] [&_pre]:max-w-full [&_pre]:overflow-x-auto"
      data-role={message.role}
    >
      {message.parts.map((part, index) => {
        if (part.type === "text")
          return (
            <div
              key={index}
              className={cn(
                "rounded-xl p-3",
                message.role === "user" && "bg-secondary",
              )}
            >
              <Streamdown>{part.text}</Streamdown>
            </div>
          );
        if (part.type === "tool-computer" || part.type === "tool-bash")
          return (
            <ToolCard
              key={part.toolCallId}
              part={part}
              running={running}
              metadata={message.metadata}
            />
          );
        return null;
      })}
    </div>
  );
}
