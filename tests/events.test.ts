import { createStore } from "jotai";
import { describe, expect, it, vi } from "vitest";
import {
  beginOperationAtom,
  beginRunAtom,
  eventErrorAtom,
  eventSummaryAtom,
  finishOperationAtom,
  finishRunAtom,
  imagesAtom,
  ingestEventAtom,
  selectedSessionAtom,
  sessionEventsAtom,
  toolEventAtom,
} from "@/lib/events/store";
import { EventRecorder } from "@/lib/events/recorder";
import type { EventUpdate } from "@/lib/events/schema";
import { context, eventFixture } from "./event-fixtures";

function activeStore() {
  const store = createStore();
  store.set(beginRunAtom, { sessionId: context.sessionId, runId: "run-1" });
  const scope = store.set(beginOperationAtom, {
    sessionId: context.sessionId,
    runId: "run-1",
  });
  return { store, scope };
}

describe("normalized event state", () => {
  it("upserts lifecycle phases, ignores duplicates and older updates, and counts distinct attempts", () => {
    const { store, scope } = activeStore();
    const complete = eventFixture(scope);
    const executing = eventFixture(scope, {
      phase: "executing",
      status: "pending",
      endedAt: null,
      duration: null,
    });
    expect(store.get(eventSummaryAtom).agentStatus).toBe("thinking");
    store.set(ingestEventAtom, { kind: "event", data: executing });
    expect(store.get(eventSummaryAtom).agentStatus).toBe("executing");
    store.set(ingestEventAtom, { kind: "event", data: complete });
    store.set(ingestEventAtom, { kind: "event", data: complete });
    store.set(ingestEventAtom, { kind: "event", data: executing });
    expect(store.get(sessionEventsAtom)).toEqual([complete]);
    expect(store.get(eventSummaryAtom)).toEqual({
      agentStatus: "thinking",
      tools: { screenshot: 1 },
      vm: {},
    });
    store.set(finishRunAtom, { runId: "run-1", outcome: "completed" });
    expect(store.get(eventSummaryAtom).agentStatus).toBe("idle");
  });

  it("sorts by execution sequence even if terminal results arrive before their earlier phases", () => {
    const { store, scope } = activeStore();
    const first = eventFixture(scope);
    const second = eventFixture(scope, {
      id: "event-2",
      sequence: [scope.sequence, 1],
      source: "vm",
      parentEventId: first.id,
    });
    store.set(ingestEventAtom, { kind: "event", data: second });
    store.set(ingestEventAtom, { kind: "event", data: first });
    store.set(ingestEventAtom, {
      kind: "event",
      data: eventFixture(scope, {
        phase: "initiated",
        status: "pending",
        startedAt: null,
        endedAt: null,
        duration: null,
      }),
    });
    expect(store.get(sessionEventsAtom)).toEqual([first, second]);
    expect(store.get(eventSummaryAtom)).toMatchObject({
      tools: { screenshot: 1 },
      vm: { screenshot: 1 },
    });
  });

  it("rejects wrong ownership, changed identity, malformed payloads, and unregistered operations", () => {
    const { store, scope } = activeStore();
    const pending = eventFixture(scope, {
      phase: "executing",
      status: "pending",
      endedAt: null,
      duration: null,
    });
    store.set(ingestEventAtom, { kind: "event", data: pending });
    for (const changed of [
      { sessionId: "other-session" },
      { runId: "other-run" },
      { operationId: "unknown-operation" },
      { toolCallId: "different-call" },
      { sandboxId: "other-desktop" },
      { sequence: [scope.sequence + 1, 0] },
    ])
      store.set(ingestEventAtom, {
        kind: "event",
        data: { ...eventFixture(scope), ...changed },
      });
    store.set(ingestEventAtom, {
      kind: "event",
      data: { ...eventFixture(scope), type: "bash", payload: {} },
    });
    expect(store.get(sessionEventsAtom)).toEqual([pending]);
    expect(store.get(eventErrorAtom)).toContain("invalid event");
  });

  it("settles only unresolved work on Stop and refuses late events or images without changing known results", () => {
    const { store, scope } = activeStore();
    const complete = eventFixture(scope);
    const pending = eventFixture(scope, {
      id: "event-2",
      phase: "executing",
      status: "pending",
      endedAt: null,
      duration: null,
      sequence: [scope.sequence, 1],
    });
    store.set(ingestEventAtom, { kind: "event", data: complete });
    store.set(ingestEventAtom, { kind: "event", data: pending });
    store.set(finishRunAtom, { runId: "run-1", outcome: "cancelled" });
    store.set(ingestEventAtom, {
      kind: "event",
      data: eventFixture(scope, {
        id: "event-2",
        sequence: [scope.sequence, 1],
      }),
    });
    store.set(ingestEventAtom, {
      kind: "image",
      data: {
        ...scope,
        id: "late-image",
        mediaType: "image/png",
        data: "AQID",
      },
    });
    expect(store.get(sessionEventsAtom)[0]).toEqual(complete);
    expect(store.get(sessionEventsAtom)[1]).toMatchObject({
      phase: "failed",
      endedAt: null,
      duration: null,
      error: { code: "cancelled" },
    });
    expect(store.get(imagesAtom)).toEqual({});
    expect(store.get(eventSummaryAtom).agentStatus).toBe("idle");
    expect(() =>
      store.set(beginOperationAtom, {
        sessionId: scope.sessionId,
        runId: scope.runId,
      }),
    ).toThrow("active task");
  });

  it("keeps other sessions isolated and allows separate cleanup events after a run closes", () => {
    const { store, scope } = activeStore();
    store.set(selectedSessionAtom, "session-2");
    store.set(finishRunAtom, { runId: "run-1", outcome: "cancelled" });
    const cleanup = store.set(beginOperationAtom, {
      sessionId: scope.sessionId,
      runId: null,
    });
    store.set(ingestEventAtom, {
      kind: "event",
      data: eventFixture(cleanup, {
        source: "vm",
        type: "desktop",
        payload: { action: "terminate" },
        toolCallId: null,
      }),
    });
    expect(store.get(selectedSessionAtom)).toBe("session-2");
    expect(store.get(sessionEventsAtom)).toHaveLength(0);
    store.set(selectedSessionAtom, scope.sessionId);
    expect(store.get(sessionEventsAtom)).toHaveLength(1);
    store.set(finishOperationAtom, {
      operationId: cleanup.operationId,
      outcome: "completed",
    });
    store.set(ingestEventAtom, {
      kind: "event",
      data: eventFixture(cleanup, { id: "late-event", source: "vm" }),
    });
    expect(store.get(sessionEventsAtom)).toHaveLength(1);
  });

  it("stores one image resource referenced by both a tool and its VM child", () => {
    const { store, scope } = activeStore();
    const image = {
      ...scope,
      id: "image-1",
      mediaType: "image/png",
      data: "AQID",
    };
    store.set(ingestEventAtom, { kind: "image", data: image });
    store.set(ingestEventAtom, { kind: "image", data: image });
    store.set(ingestEventAtom, {
      kind: "event",
      data: eventFixture(scope, { payload: { imageId: image.id } }),
    });
    store.set(ingestEventAtom, {
      kind: "event",
      data: eventFixture(scope, {
        id: "vm-1",
        source: "vm",
        parentEventId: "event-1",
        payload: { imageId: image.id },
        sequence: [scope.sequence, 1],
      }),
    });
    expect(Object.keys(store.get(imagesAtom))).toEqual([image.id]);
    expect(
      store
        .get(sessionEventsAtom)
        .every(
          (event) =>
            event.type === "screenshot" && event.payload.imageId === image.id,
        ),
    ).toBe(true);
  });
});

it("resolves repeated tool call IDs within their own task run", () => {
  const { store, scope } = activeStore();
  store.set(ingestEventAtom, { kind: "event", data: eventFixture(scope) });
  store.set(finishRunAtom, { runId: "run-1", outcome: "completed" });
  store.set(beginRunAtom, { sessionId: scope.sessionId, runId: "run-2" });
  const next = store.set(beginOperationAtom, {
    sessionId: scope.sessionId,
    runId: "run-2",
  });
  store.set(ingestEventAtom, {
    kind: "event",
    data: eventFixture(next, {
      id: "event-2",
      phase: "executing",
      status: "pending",
      endedAt: null,
      duration: null,
    }),
  });
  expect(store.get(toolEventAtom("run-1", "call-1"))?.status).toBe("complete");
  expect(store.get(toolEventAtom("run-2", "call-1"))?.status).toBe("pending");
});

describe("execution-side event recording", () => {
  it("streams pending phases before completion and measures execution independently of delivery", async () => {
    const updates: EventUpdate[] = [];
    const recorder = new EventRecorder(
      context,
      (update) => updates.push(update),
      "desktop-1",
    );
    let release!: () => void;
    vi.spyOn(performance, "now")
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(10)
      .mockReturnValueOnce(22)
      .mockReturnValueOnce(23);
    const result = recorder.run(
      { type: "screenshot", payload: {} },
      "tool",
      (trace) =>
        trace.vm(
          { type: "screenshot", payload: {} },
          () =>
            new Promise<void>((resolve) => {
              release = resolve;
            }),
        ),
      { toolCallId: "call-1" },
    );
    expect(
      updates.map((update) => update.kind === "event" && update.data.phase),
    ).toEqual(["initiated", "executing", "initiated", "executing"]);
    release();
    await result;
    const events = updates.flatMap((update) =>
      update.kind === "event" ? [update.data] : [],
    );
    const parent = events.find(
      (event) => event.source === "tool" && event.phase === "completed",
    );
    const child = events.find(
      (event) => event.source === "vm" && event.phase === "completed",
    );
    expect(child).toMatchObject({
      duration: 12,
      parentEventId: parent?.id,
      toolCallId: "call-1",
    });
    expect(parent).toMatchObject({ duration: 13 });
    expect(new Set(events.map((event) => event.id)).size).toBe(2);
  });

  it("records failed pre-execution validation with unknown duration and without inventing a desktop action", () => {
    const updates: EventUpdate[] = [];
    new EventRecorder(context, (update) => updates.push(update)).invalidTool(
      "call-1",
      "computer",
      { action: "unknown" },
    );
    expect(updates).toHaveLength(2);
    expect(updates[1]).toMatchObject({
      kind: "event",
      data: {
        source: "tool",
        phase: "failed",
        startedAt: null,
        duration: null,
        error: { code: "invalid_input" },
      },
    });
  });
});
