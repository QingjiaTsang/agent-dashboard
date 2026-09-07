"use client";
import { useAtomValue } from "jotai";
import { Monitor, Loader2, Power } from "lucide-react";
import { useWorkspaceDesktop, taskBusyAtom } from "@/lib/desktop-context";
import { Button } from "./ui/button";
import { DesktopViewer } from "./desktop-viewer";
import { ToolDetails } from "./tool-details";

function DesktopToolbar() {
  const { desktop } = useWorkspaceDesktop();
  const busy = useAtomValue(taskBusyAtom);
  const pending = desktop.phase === "preparing" || desktop.phase === "stopping";
  return (
    <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-white px-4 py-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Monitor className="size-4 text-zinc-500" />
        Live desktop
      </h2>
      <div className="flex items-center gap-2">
        <span role="status" className="text-xs text-zinc-500">
          {desktop.phase === "preparing"
            ? "Preparing desktop..."
            : desktop.phase === "stopping"
              ? "Stopping desktop..."
              : desktop.connection
                ? "Desktop ready"
                : "Desktop not started"}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={busy || pending}
          onClick={() =>
            void (desktop.connection ? desktop.end() : desktop.prepare()).catch(
              () => undefined,
            )
          }
        >
          {pending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Power className="size-3.5" />
          )}
          {desktop.connection ? "End desktop" : "Start desktop"}
        </Button>
      </div>
    </div>
  );
}

function DesktopSurface() {
  const { desktop } = useWorkspaceDesktop();
  return (
    <div className="min-h-48 flex-1 overflow-hidden bg-zinc-100">
      {desktop.connection ? (
        <DesktopViewer
          key={desktop.connection.id}
          streamUrl={desktop.connection.streamUrl}
        />
      ) : (
        <div className="flex h-full min-h-48 flex-col items-center justify-center p-6 text-center">
          <span className="mb-5 flex size-14 items-center justify-center rounded-2xl border border-zinc-200 bg-white text-zinc-400 shadow-sm">
            <Monitor className="size-6" />
          </span>
          <h3 className="text-sm font-medium">
            {desktop.phase === "preparing"
              ? "Preparing your desktop..."
              : "Your agent’s desktop will appear here"}
          </h3>
          <p className="mt-2 max-w-xs text-xs leading-5 text-zinc-500">
            Send a task or select Start desktop when you are ready. Each session
            uses its own temporary desktop.
          </p>
        </div>
      )}
    </div>
  );
}

export function DesktopPanel() {
  return (
    <section
      aria-label="Desktop and tool details"
      className="flex h-full min-w-0 flex-col"
    >
      <DesktopToolbar />
      <DesktopSurface />
      <ToolDetails />
    </section>
  );
}
