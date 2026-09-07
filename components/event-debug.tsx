"use client";
import { useAtomValue, useSetAtom } from "jotai";
import {
  eventErrorAtom,
  eventSummaryAtom,
  selectedEventRecordAtom,
  sessionEventsAtom,
} from "@/lib/events/store";
import type { AgentEvent } from "@/lib/events/schema";
import { inspectEventAtom } from "@/lib/workspace-view";

export function eventDuration(event: AgentEvent) {
  return event.duration === null
    ? event.status === "pending"
      ? "In progress"
      : "Duration unknown"
    : `${Math.round(event.duration)} ms`;
}

export function EventDebug() {
  const events = useAtomValue(sessionEventsAtom);
  const summary = useAtomValue(eventSummaryAtom);
  const error = useAtomValue(eventErrorAtom);
  const selected = useAtomValue(selectedEventRecordAtom);
  const select = useSetAtom(inspectEventAtom);
  return (
    <section
      aria-label="Execution events"
      className="shrink-0 border-t px-4 py-2 text-xs [overflow-wrap:anywhere]"
    >
      <p role="status">Agent: {summary.agentStatus}</p>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <details className="mt-1">
        <summary className="cursor-pointer py-2 font-medium">
          Debug · {events.length} events
        </summary>
        <div className="max-h-[min(14rem,25dvh)] space-y-2 overflow-auto overscroll-contain py-2">
          <p>
            Tool attempts:{" "}
            {Object.entries(summary.tools)
              .map(([type, count]) => `${type}: ${count}`)
              .join(", ") || "0"}
          </p>
          <p>
            VM operations:{" "}
            {Object.entries(summary.vm)
              .map(([type, count]) => `${type}: ${count}`)
              .join(", ") || "0"}
          </p>
          <ol className="space-y-1">
            {events.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => select(event.id)}
                  aria-pressed={selected?.id === event.id}
                  className="min-h-11 w-full rounded border px-2 py-2 text-left focus-visible:ring-2"
                >
                  {event.sequence.join(".")} · {event.source} ·{" "}
                  {event.type === "desktop" || event.type === "pointer"
                    ? event.payload.action
                    : event.type}{" "}
                  · {event.phase} · {eventDuration(event)}
                </button>
              </li>
            ))}
          </ol>
        </div>
      </details>
    </section>
  );
}
