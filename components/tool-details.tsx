"use client";
import { useMemo } from "react";
import { atom, useAtomValue, useSetAtom } from "jotai";
import { ScanSearch, X } from "lucide-react";
import {
  imagesAtom,
  selectedEventAtom,
  selectedEventRecordAtom,
} from "@/lib/events/store";
import { EventDuration } from "./event-duration";
import { workspaceViewAtom } from "@/lib/workspace-view";

export function ToolDetails() {
  const event = useAtomValue(selectedEventRecordAtom);
  const select = useSetAtom(selectedEventAtom);
  const setView = useSetAtom(workspaceViewAtom);
  const imageId =
    event?.type === "screenshot" ? event.payload.imageId : undefined;
  const capture = useAtomValue(
    useMemo(
      () =>
        atom((get) => {
          const image = imageId ? get(imagesAtom)[imageId] : undefined;
          return image?.sessionId === event?.sessionId ? image : undefined;
        }),
      [imageId, event?.sessionId],
    ),
  );
  return (
    <section
      aria-label="Tool details"
      id="workspace-details"
      className="max-h-[48%] shrink-0 overflow-y-auto overscroll-contain border-t bg-white [overflow-wrap:anywhere] compact:min-h-0 compact:max-h-none compact:flex-1 compact:border-t-0 compact:group-data-[view=desktop]/workspace:hidden"
    >
      <div className="sticky top-0 z-10 flex min-h-12 items-center justify-between border-b bg-white px-4">
        <h2
          id="workspace-details-heading"
          tabIndex={-1}
          className="flex items-center gap-2 text-xs font-semibold outline-none"
        >
          <ScanSearch className="size-4 text-zinc-500" />
          {event ? `${event.type} details` : "Tool inspector"}
        </h2>
        {event && (
          <button
            type="button"
            aria-label="Close tool details"
            className="flex size-11 items-center justify-center rounded hover:bg-zinc-100 focus-visible:ring-2"
            onClick={() => {
              select(null);
              setView("chat");
            }}
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {!event ? (
        <p className="px-4 py-5 text-xs leading-5 text-zinc-500">
          Select a tool card or Debug event to inspect its result. Your live
          desktop stays connected while you inspect.
        </p>
      ) : (
        <div className="space-y-4 p-4 text-sm">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded bg-zinc-100 px-2 py-1">
              {event.source === "tool" ? "Model tool" : "VM operation"}
            </span>
            <span className="rounded bg-zinc-100 px-2 py-1">
              {event.status}
            </span>
            <span className="py-1 text-zinc-500">
              <EventDuration event={event} />
            </span>
          </div>
          {event.error && (
            <p
              role="alert"
              className="rounded border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              {event.error.message}
            </p>
          )}
          {event.type === "screenshot" && (
            <figure>
              <figcaption className="mb-2 text-xs leading-5 text-zinc-500">
                Historical screenshot ·{" "}
                {event.endedAt
                  ? new Date(event.endedAt).toLocaleString()
                  : "Capture not confirmed"}
                . This is a saved capture, not the live desktop.
              </figcaption>
              {capture ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`data:${capture.mediaType};base64,${capture.data}`}
                    alt="Selected historical screenshot"
                    className="h-auto w-full rounded border"
                  />
                  <a
                    href={`data:${capture.mediaType};base64,${capture.data}`}
                    download={`screenshot-${capture.id}.png`}
                    className="mt-2 inline-flex min-h-11 items-center text-xs underline"
                  >
                    Download full-resolution capture
                  </a>
                </>
              ) : (
                <p className="text-xs text-zinc-500">
                  {event.status === "pending"
                    ? "Waiting for capture…"
                    : "No confirmed image is available for this event."}
                </p>
              )}
            </figure>
          )}
          {event.type === "bash" ? (
            <div className="space-y-3">
              <div>
                <h3 className="mb-1 text-xs font-medium">Command</h3>
                <pre className="overflow-auto rounded-md bg-zinc-950 p-3 font-mono text-xs text-zinc-100">
                  {event.payload.command || "No command supplied"}
                </pre>
              </div>
              <div>
                <h3 className="mb-1 text-xs font-medium">Standard output</h3>
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded border bg-zinc-50 p-3 text-xs">
                  {event.payload.stdout || "No output"}
                </pre>
              </div>
              {event.payload.stderr && (
                <div>
                  <h3 className="mb-1 text-xs font-medium">Standard error</h3>
                  <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded border border-red-200 bg-red-50 p-3 text-xs">
                    {event.payload.stderr}
                  </pre>
                </div>
              )}
              {event.payload.exitCode !== undefined && (
                <p className="text-xs">Exit code: {event.payload.exitCode}</p>
              )}
            </div>
          ) : (
            event.type !== "screenshot" && (
              <dl className="space-y-2">
                {Object.entries(event.payload).map(([key, value]) => (
                  <div
                    key={key}
                    className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3"
                  >
                    <dt className="text-xs capitalize text-zinc-500">{key}</dt>
                    <dd className="whitespace-pre-wrap break-all font-mono text-xs">
                      {Array.isArray(value) ? value.join(", ") : String(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            )
          )}
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-xs font-medium">
              Structured event data
            </summary>
            <pre
              aria-label="Selected event data"
              className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded border bg-zinc-50 p-3 text-xs"
            >
              {JSON.stringify(event, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </section>
  );
}
