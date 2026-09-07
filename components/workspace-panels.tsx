"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useAtom } from "jotai";
import { MessageSquare, Monitor, ScanSearch } from "lucide-react";
import { workspaceViewAtom } from "@/lib/workspace-view";
import { ChatPanel } from "./chat-panel";
import { DesktopPanel } from "./desktop-panel";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "./ui/resizable";

function WorkspaceViews({ children }: { children: ReactNode }) {
  const [view, setView] = useAtom(workspaceViewAtom);
  const navigation = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      if (viewport.scale === 1) {
        document.documentElement.style.setProperty(
          "--workspace-height",
          `${viewport.height}px`,
        );
      }
    };
    resize();
    viewport.addEventListener("resize", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      document.documentElement.style.removeProperty("--workspace-height");
    };
  }, []);

  useEffect(() => {
    if (navigation.current?.getClientRects().length) {
      document
        .getElementById(`workspace-${view}-heading`)
        ?.focus({ preventScroll: true });
    }
  }, [view]);

  return (
    <div
      className="group/workspace flex min-h-0 flex-1 flex-col"
      data-view={view}
    >
      <div
        ref={navigation}
        role="group"
        aria-label="Workspace views"
        className="hidden shrink-0 gap-1 border-b bg-white p-2 compact:flex"
      >
        {(
          [
            ["chat", "Chat", MessageSquare],
            ["desktop", "Desktop", Monitor],
            ["details", "Details", ScanSearch],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            aria-controls={`workspace-${value}`}
            onClick={() => setView(value)}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg text-xs font-medium text-zinc-500 hover:bg-zinc-50 aria-pressed:bg-zinc-900 aria-pressed:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

export function WorkspacePanels() {
  return (
    <WorkspaceViews>
      <ResizablePanelGroup
        direction="horizontal"
        keyboardResizeBy={5}
        className="min-h-0 flex-1"
      >
        <ResizablePanel
          id="chat"
          defaultSize={43}
          minSize={36}
          className="min-w-0 compact:flex-1! compact:group-data-[view=desktop]/workspace:hidden compact:group-data-[view=details]/workspace:hidden"
        >
          <ChatPanel />
        </ResizablePanel>
        <ResizableHandle
          withHandle
          aria-label="Resize chat and desktop"
          className="z-10 compact:hidden"
        />
        <ResizablePanel
          id="desktop"
          defaultSize={57}
          minSize={40}
          className="min-w-0 compact:flex-1! compact:group-data-[view=chat]/workspace:hidden"
        >
          <DesktopPanel />
        </ResizablePanel>
      </ResizablePanelGroup>
    </WorkspaceViews>
  );
}
