"use client";
import { Provider } from "jotai";
import { Monitor } from "lucide-react";
import { DesktopProvider } from "@/lib/desktop-context";
import {
  SessionNavigation,
  WorkspaceWarning,
  StorageNotice,
} from "@/components/session-navigation";
import { ChatPanel } from "@/components/chat-panel";
import { DesktopPanel } from "@/components/desktop-panel";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";

export default function Chat() {
  return (
    <Provider>
      <DesktopProvider>
        <main className="flex h-dvh min-w-0 flex-col overflow-hidden bg-zinc-50 text-zinc-900">
          <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b bg-white px-5">
            <div className="flex items-center gap-3">
              <span className="flex size-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
                <Monitor className="size-4" />
              </span>
              <span className="text-sm font-semibold tracking-tight">
                Agent workspace
              </span>
              <span className="hidden border-l pl-3 text-xs text-zinc-500 sm:inline">
                Observe. Inspect. Continue.
              </span>
            </div>
            <SessionNavigation />
          </header>
          <WorkspaceWarning />
          <StorageNotice />
          <ResizablePanelGroup
            direction="horizontal"
            keyboardResizeBy={5}
            className="min-h-0 flex-1"
          >
            <ResizablePanel id="chat" defaultSize={43} minSize={36}>
              <ChatPanel />
            </ResizablePanel>
            <ResizableHandle
              withHandle
              aria-label="Resize chat and desktop"
              className="z-10"
            />
            <ResizablePanel id="desktop" defaultSize={57} minSize={40}>
              <DesktopPanel />
            </ResizablePanel>
          </ResizablePanelGroup>
        </main>
      </DesktopProvider>
    </Provider>
  );
}
