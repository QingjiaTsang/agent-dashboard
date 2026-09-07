import { atom, type createStore } from "jotai";
import { z } from "zod";
import {
  agentEventSchema,
  imageResourceSchema,
  type AgentEvent,
} from "@/lib/events/schema";
import {
  eventsAtom,
  imagesAtom,
  selectedSessionAtom,
  restoreEventHistoryAtom,
} from "@/lib/events/store";
import { savedMessageSchema, saveMessages, restoreMessages } from "./messages";
import { sessionsAtom, type Workspace } from "./workspace";

export const STORAGE_KEY = "agent-workspace.history.v1";
export const storageStateAtom = atom<{
  status: "saved" | "saving" | "unsaved" | "blocked";
  message: string | null;
}>({ status: "saved", message: null });
export const sessionMetaSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  createdAt: z.number(),
  updatedAt: z.number(),
  phase: z.enum([
    "idle",
    "running",
    "stopping",
    "completed",
    "failed",
    "cancelled",
    "interrupted",
  ]),
  unseen: z.boolean(),
  error: z.string().nullable(),
  notice: z.string().nullable(),
});
const snapshotSchema = z.object({
  version: z.literal(1),
  selectedSessionId: z.string().nullable(),
  sessions: z.array(
    z.object({
      meta: sessionMetaSchema,
      messages: z.array(savedMessageSchema),
      draft: z.string(),
    }),
  ),
  events: z.array(agentEventSchema),
  images: z.array(imageResourceSchema),
});

function settleEvent(event: AgentEvent): AgentEvent {
  return event.status === "pending"
    ? {
        ...event,
        phase: "failed",
        status: "error",
        endedAt: null,
        duration: null,
        error: {
          code: "interrupted",
          message:
            "The page reloaded before a confirmed result arrived. The remote outcome and duration are unknown.",
        },
      }
    : event;
}

export class HistoryStorage {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private unsubscribe: (() => void)[] = [];
  private blocked = false;
  private disposed = false;
  private deletionUnsaved = false;
  constructor(
    private workspace: Workspace,
    private store: ReturnType<typeof createStore>,
    private storage: Pick<Storage, "getItem" | "setItem">,
  ) {}

  restore() {
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = snapshotSchema.parse(JSON.parse(raw));
      const ids = new Set(data.sessions.map((session) => session.meta.id));
      const eventIds = new Set(data.events.map((event) => event.id));
      const imageIds = new Set(data.images.map((image) => image.id));
      if (
        ids.size !== data.sessions.length ||
        eventIds.size !== data.events.length ||
        imageIds.size !== data.images.length ||
        (data.selectedSessionId !== null && !ids.has(data.selectedSessionId))
      )
        throw new Error("Invalid saved identities.");
      if (
        data.events.some((event) => !ids.has(event.sessionId)) ||
        data.images.some((image) => !ids.has(image.sessionId))
      )
        throw new Error("Invalid saved ownership.");
      const images = Object.fromEntries(
        data.images.map((image) => [image.id, image]),
      );
      for (const session of data.sessions)
        if (
          new Set(session.messages.map((message) => message.id)).size !==
          session.messages.length
        )
          throw new Error("Duplicate saved message identities.");
      const events = Object.fromEntries(
        data.events.map((event) => [event.id, event]),
      );
      for (const event of data.events) {
        if (event.parentEventId) {
          const parent = events[event.parentEventId];
          if (
            !parent ||
            parent.sessionId !== event.sessionId ||
            parent.runId !== event.runId ||
            parent.operationId !== event.operationId
          )
            throw new Error("Invalid saved parent event.");
        }
        if (event.type === "screenshot" && event.payload.imageId) {
          const image = images[event.payload.imageId];
          if (
            !image ||
            image.sessionId !== event.sessionId ||
            image.runId !== event.runId
          )
            throw new Error("Invalid saved screenshot reference.");
        }
      }
      // Validate every session before publishing any recovered state.
      const sessions = data.sessions.map(({ meta, messages, draft }) => ({
        meta,
        messages: restoreMessages(messages, meta.id, images),
        draft,
      }));
      for (const { meta, messages, draft } of sessions) {
        const interrupted =
          meta.phase === "running" || meta.phase === "stopping";
        this.workspace.attach(
          {
            ...meta,
            phase: interrupted ? "interrupted" : meta.phase,
            error: interrupted
              ? "This task was interrupted by a page reload. It will not resume automatically."
              : meta.error,
            notice:
              "History restored. The previous live desktop is unavailable; a new task prepares a fresh desktop.",
          },
          messages,
          draft,
        );
      }
      this.store.set(restoreEventHistoryAtom, {
        events: data.events.map(settleEvent),
        images: data.images,
      });
      this.store.set(
        selectedSessionAtom,
        data.selectedSessionId ?? data.sessions[0]?.meta.id ?? null,
      );
      return sessions.length > 0;
    } catch {
      this.blocked = true;
      this.store.set(storageStateAtom, {
        status: "blocked",
        message:
          "Saved history could not be read or uses an unsupported format. The original saved data has been left untouched. You can work in memory or explicitly replace it with the current workspace.",
      });
      return false;
    }
  }

  start() {
    this.disposed = false;
    if (this.unsubscribe.length) return;
    this.unsubscribe = [
      sessionsAtom,
      eventsAtom,
      imagesAtom,
      selectedSessionAtom,
    ].map((target) => this.store.sub(target, () => this.schedule()));
  }

  schedule = () => {
    if (this.disposed || this.blocked || this.timer) return;
    if (this.store.get(storageStateAtom).status !== "unsaved")
      this.store.set(storageStateAtom, { status: "saving", message: null });
    this.timer = setTimeout(this.flush, 500);
  };

  flush = () => {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.blocked || this.disposed) return;
    try {
      const images = this.store.get(imagesAtom);
      const snapshot = {
        version: 1,
        selectedSessionId: this.store.get(selectedSessionAtom),
        sessions: Object.values(this.store.get(sessionsAtom)).map((meta) => {
          const runtime = this.workspace.runtimes.get(meta.id);
          if (!runtime) throw new Error("Session history is unavailable.");
          return {
            meta,
            messages: saveMessages(runtime.chat.messages, meta.id, images),
            draft: this.store.get(runtime.draft),
          };
        }),
        events: Object.values(this.store.get(eventsAtom)),
        images: Object.values(images),
      };
      this.storage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      this.deletionUnsaved = false;
      this.store.set(storageStateAtom, { status: "saved", message: null });
    } catch {
      this.store.set(storageStateAtom, {
        status: "unsaved",
        message: this.deletionUnsaved
          ? "Changes are not saved. The deletion has not been saved and the session may reappear after reload. The previous saved history and current in-memory changes are retained. Retry saving or delete more history."
          : "Changes are not saved. Storage may be full or unavailable. The previous saved history and current in-memory changes are retained. Retry saving or delete selected history.",
      });
    }
  };

  deleted() {
    this.deletionUnsaved = true;
    this.flush();
  }
  replaceUnreadable = () => {
    this.blocked = false;
    this.flush();
  };
  suspend() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.unsubscribe.forEach((fn) => fn());
    this.unsubscribe = [];
    this.disposed = true;
  }
}
