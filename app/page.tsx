"use client";
import { Provider } from "jotai";
import { Monitor } from "lucide-react";
import { DesktopProvider } from "@/lib/desktop-context";
import {
  SessionNavigation,
  WorkspaceWarning,
  StorageNotice,
} from "@/components/session-navigation";
import { WorkspacePanels } from "@/components/workspace-panels";

export default function Chat() {
  return (
    <Provider>
      <DesktopProvider>
        <main className="flex h-[var(--workspace-height,100dvh)] min-w-0 flex-col overflow-hidden bg-zinc-50 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-zinc-900 touch:[&_button]:min-h-11 touch:[&_summary]:min-h-11">
          <header className="flex min-h-16 shrink-0 items-center justify-between gap-2 border-b bg-white px-3 sm:px-5 compact:min-h-14 [@media(height<500px)]:min-h-12">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
                <Monitor className="size-4" />
              </span>
              <span className="text-sm font-semibold tracking-tight">
                Agent workspace
              </span>
              <span className="hidden border-l pl-3 text-xs text-zinc-500 lg:inline">
                Observe. Inspect. Continue.
              </span>
            </div>
            <SessionNavigation />
          </header>
          <WorkspaceWarning />
          <StorageNotice />
          <WorkspacePanels />
        </main>
      </DesktopProvider>
    </Provider>
  );
}
