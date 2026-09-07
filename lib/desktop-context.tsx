"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { atom } from "jotai";
import { useDesktop } from "./use-desktop";

export const taskBusyAtom = atom(false);
const DesktopContext = createContext<{
  sessionId: string;
  desktop: ReturnType<typeof useDesktop>;
} | null>(null);

export function DesktopProvider({ children }: { children: ReactNode }) {
  const [sessionId] = useState(() => crypto.randomUUID());
  const desktop = useDesktop(sessionId);
  return (
    <DesktopContext value={{ sessionId, desktop }}>{children}</DesktopContext>
  );
}

export function useWorkspaceDesktop() {
  const value = useContext(DesktopContext);
  if (!value) throw new Error("DesktopProvider is required.");
  return value;
}
