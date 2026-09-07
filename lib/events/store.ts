import { atom } from "jotai";
import {
  eventUpdateSchema,
  type AgentEvent,
  type EventContext,
  type ImageResource,
} from "./schema";

type Outcome = "completed" | "failed" | "cancelled";
type Run = { sessionId: string; active: boolean; outcome: "running" | Outcome };
export const eventsAtom = atom<Record<string, AgentEvent>>({});
const deletedSessionsAtom = atom<ReadonlySet<string>>(new Set<string>());
export const imagesAtom = atom<Record<string, ImageResource>>({});
export const selectedSessionAtom = atom<string | null>(null);
export const selectedEventAtom = atom<string | null>(null);
const runsAtom = atom<Record<string, Run>>({});
const closedOperationsAtom = atom<ReadonlySet<string>>(new Set<string>());
const registeredOperationsAtom = atom<Record<string, EventContext>>({});
const nextSequenceAtom = atom(0);
export const eventErrorAtom = atom<string | null>(null);
const phaseOrder = { initiated: 0, executing: 1, completed: 2, failed: 2 };

export const beginRunAtom = atom(
  null,
  (get, set, scope: { sessionId: string; runId: string }) => {
    if (get(deletedSessionsAtom).has(scope.sessionId))
      throw new Error("The session was deleted.");
    if (get(runsAtom)[scope.runId])
      throw new Error("A task run cannot be restarted.");
    set(runsAtom, {
      ...get(runsAtom),
      [scope.runId]: {
        sessionId: scope.sessionId,
        active: true,
        outcome: "running",
      },
    });
    if (!get(selectedSessionAtom)) set(selectedSessionAtom, scope.sessionId);
  },
);

export const beginOperationAtom = atom(
  null,
  (
    get,
    set,
    scope: { sessionId: string; runId: string | null },
  ): EventContext => {
    if (scope.runId) {
      const run = get(runsAtom)[scope.runId];
      if (!run?.active || run.sessionId !== scope.sessionId)
        throw new Error(
          "The operation requires an active task in its own session.",
        );
    }
    const context = {
      ...scope,
      operationId: crypto.randomUUID(),
      sequence: get(nextSequenceAtom),
    };
    set(nextSequenceAtom, context.sequence + 1);
    set(registeredOperationsAtom, {
      ...get(registeredOperationsAtom),
      [context.operationId]: context,
    });
    if (!get(selectedSessionAtom)) set(selectedSessionAtom, scope.sessionId);
    return context;
  },
);

export const ingestEventAtom = atom(null, (get, set, input: unknown) => {
  const parsed = eventUpdateSchema.safeParse(input);
  if (!parsed.success) {
    set(eventErrorAtom, "An invalid event update was rejected.");
    return;
  }
  const update = parsed.data;
  if (get(deletedSessionsAtom).has(update.data.sessionId)) return;
  const context = get(registeredOperationsAtom)[update.data.operationId];
  if (
    !context ||
    context.sessionId !== update.data.sessionId ||
    context.runId !== update.data.runId ||
    get(closedOperationsAtom).has(context.operationId)
  )
    return;
  if (update.kind === "image") {
    if (!get(imagesAtom)[update.data.id])
      set(imagesAtom, { ...get(imagesAtom), [update.data.id]: update.data });
    return;
  }
  const event = update.data;
  if (
    event.sequence[0] !== context.sequence ||
    (event.source === "tool" && !event.runId)
  )
    return;
  const previous = get(eventsAtom)[event.id];
  if (
    previous &&
    (previous.operationId !== event.operationId ||
      previous.type !== event.type ||
      previous.source !== event.source ||
      previous.toolCallId !== event.toolCallId ||
      previous.parentEventId !== event.parentEventId ||
      previous.timestamp !== event.timestamp ||
      previous.sequence[1] !== event.sequence[1] ||
      (previous.sandboxId !== null && previous.sandboxId !== event.sandboxId) ||
      previous.status !== "pending" ||
      phaseOrder[event.phase] <= phaseOrder[previous.phase])
  )
    return;
  set(eventsAtom, { ...get(eventsAtom), [event.id]: event });
});

export const finishOperationAtom = atom(
  null,
  (get, set, args: { operationId: string; outcome: Outcome }) => {
    if (get(closedOperationsAtom).has(args.operationId)) return;
    set(
      closedOperationsAtom,
      new Set([...get(closedOperationsAtom), args.operationId]),
    );
    const events = { ...get(eventsAtom) };
    for (const event of Object.values(events)) {
      if (event.operationId === args.operationId && event.status === "pending")
        events[event.id] = {
          ...event,
          phase: "failed",
          status: "error",
          endedAt: null,
          duration: null,
          error: {
            code: args.outcome === "cancelled" ? "cancelled" : "interrupted",
            message:
              "The operation ended without a confirmed result. Its duration and remote outcome are unknown.",
          },
        };
    }
    set(eventsAtom, events);
  },
);

export const finishRunAtom = atom(
  null,
  (get, set, args: { runId: string; outcome: Outcome }) => {
    const run = get(runsAtom)[args.runId];
    if (!run?.active) return;
    set(runsAtom, {
      ...get(runsAtom),
      [args.runId]: { ...run, active: false, outcome: args.outcome },
    });
    for (const context of Object.values(get(registeredOperationsAtom)))
      if (context.runId === args.runId)
        set(finishOperationAtom, {
          operationId: context.operationId,
          outcome: args.outcome,
        });
  },
);

export const sessionEventsAtom = atom((get) =>
  Object.values(get(eventsAtom))
    .filter((event) => event.sessionId === get(selectedSessionAtom))
    .sort(
      (a, b) =>
        a.sequence[0] - b.sequence[0] ||
        a.sequence[1] - b.sequence[1] ||
        a.id.localeCompare(b.id),
    ),
);
export const selectedEventRecordAtom = atom((get) => {
  const id = get(selectedEventAtom);
  const event = id ? get(eventsAtom)[id] : undefined;
  return event?.sessionId === get(selectedSessionAtom) ? event : undefined;
});
export const toolEventAtom = (runId: string | undefined, toolCallId: string) =>
  atom((get) =>
    get(sessionEventsAtom).find(
      (event) =>
        event.source === "tool" &&
        event.runId === runId &&
        event.toolCallId === toolCallId,
    ),
  );
export const eventSummaryAtom = atom((get) => {
  const events = get(sessionEventsAtom);
  const tools: Record<string, number> = {};
  const vm: Record<string, number> = {};
  for (const event of events) {
    const counts = event.source === "tool" ? tools : vm;
    const key =
      event.type === "desktop" || event.type === "pointer"
        ? `${event.type}.${event.payload.action}`
        : event.type;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const active = Object.entries(get(runsAtom))
    .filter(
      ([, run]) => run.sessionId === get(selectedSessionAtom) && run.active,
    )
    .map(([id]) => id);
  const executing = events.some(
    (event) =>
      event.source === "tool" &&
      event.phase === "executing" &&
      event.runId !== null &&
      active.includes(event.runId),
  );
  return {
    tools,
    vm,
    agentStatus: executing ? "executing" : active.length ? "thinking" : "idle",
  };
});

export const removeSessionEventsAtom = atom(
  null,
  (get, set, sessionId: string) => {
    set(deletedSessionsAtom, new Set([...get(deletedSessionsAtom), sessionId]));
    const selected = get(selectedEventAtom);
    if (selected && get(eventsAtom)[selected]?.sessionId === sessionId)
      set(selectedEventAtom, null);
    set(
      eventsAtom,
      Object.fromEntries(
        Object.entries(get(eventsAtom)).filter(
          ([, event]) => event.sessionId !== sessionId,
        ),
      ),
    );
    set(
      imagesAtom,
      Object.fromEntries(
        Object.entries(get(imagesAtom)).filter(
          ([, image]) => image.sessionId !== sessionId,
        ),
      ),
    );
    for (const [runId, run] of Object.entries(get(runsAtom)))
      if (run.sessionId === sessionId)
        set(finishRunAtom, { runId, outcome: "cancelled" });
  },
);

export const restoreEventHistoryAtom = atom(
  null,
  (_get, set, history: { events: AgentEvent[]; images: ImageResource[] }) => {
    set(
      eventsAtom,
      Object.fromEntries(history.events.map((event) => [event.id, event])),
    );
    set(
      imagesAtom,
      Object.fromEntries(history.images.map((image) => [image.id, image])),
    );
    set(
      nextSequenceAtom,
      history.events.reduce(
        (next, event) => Math.max(next, event.sequence[0] + 1),
        0,
      ),
    );
  },
);
