"use client";
import type { ChatStatus } from "ai";
import type { AgentUIMessage } from "@/lib/ai/types";
import { Streamdown } from "streamdown";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function PreviewMessage({
  message,
  status,
}: {
  message: AgentUIMessage;
  status: ChatStatus;
}) {
  const running = status === "submitted" || status === "streaming";
  return (
    <div className="space-y-3" data-role={message.role}>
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
        if (part.type !== "tool-computer" && part.type !== "tool-bash")
          return null;
        const pending =
          part.state === "input-streaming" || part.state === "input-available";
        const label =
          part.type === "tool-computer"
            ? (part.input?.action ?? "Computer action")
            : "Bash";
        const state =
          part.state === "output-error"
            ? "Failed"
            : part.state === "output-available"
              ? "Complete"
              : pending && running
                ? "Running"
                : "Interrupted";
        return (
          <div
            key={part.toolCallId}
            className="rounded-lg border bg-zinc-50 p-3 text-sm"
            aria-label={`${label}: ${state}`}
          >
            <div className="flex items-center justify-between gap-3 font-medium">
              <span>{label}</span>
              <span className="flex items-center gap-2">
                {state === "Running" && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                {state}
              </span>
            </div>
            {part.type === "tool-computer" && part.input?.coordinate && (
              <p>Coordinates: {part.input.coordinate.join(", ")}</p>
            )}
            {part.type === "tool-computer" && part.input?.text && (
              <p className="whitespace-pre-wrap break-words">
                {part.input.text}
              </p>
            )}
            {part.type === "tool-bash" && part.input?.command && (
              <pre className="overflow-auto whitespace-pre-wrap">
                {part.input.command}
              </pre>
            )}
            {part.state === "output-error" && (
              <p role="alert" className="mt-2 text-red-700">
                {part.errorText}
              </p>
            )}
            {part.type === "tool-computer" &&
              part.state === "output-available" &&
              (part.output.type === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`data:image/png;base64,${part.output.data}`}
                  alt="Desktop screenshot"
                  className="mt-2 w-full rounded"
                />
              ) : (
                <p>{part.output.text}</p>
              ))}
            {part.type === "tool-bash" && part.state === "output-available" && (
              <pre className="mt-2 overflow-auto whitespace-pre-wrap">
                {part.output.stdout}
                {part.output.stderr}
              </pre>
            )}
          </div>
        );
      })}
    </div>
  );
}
