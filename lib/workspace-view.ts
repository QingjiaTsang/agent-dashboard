import { atom } from "jotai";
import { selectedEventAtom } from "./events/store";

export const workspaceViewAtom = atom<"chat" | "desktop" | "details">("chat");

export const inspectEventAtom = atom(null, (_get, set, eventId: string) => {
  set(selectedEventAtom, eventId);
  set(workspaceViewAtom, "details");
});
