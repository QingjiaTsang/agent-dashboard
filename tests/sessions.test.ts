// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "jotai";
import {
  Workspace,
  sessionsAtom,
  capacityAtom,
  cleanupWarningAtom,
} from "@/lib/sessions/workspace";
import { STORAGE_KEY, storageStateAtom } from "@/lib/sessions/storage";
import { messagesForModel } from "@/lib/sessions/messages";
import {
  beginRunAtom,
  beginOperationAtom,
  eventsAtom,
  finishRunAtom,
  imagesAtom,
  ingestEventAtom,
  selectedSessionAtom,
} from "@/lib/events/store";
import { eventFixture, operationResult } from "./event-fixtures";
import { SessionDesktop } from "@/lib/sessions/desktop";
import { createUIMessageStreamResponse, type UIMessageChunk } from "ai";
import { eventContextSchema } from "@/lib/events/schema";

const workspaces: Workspace[] = [];
function openWorkspace() {
  const store = createStore();
  const workspace = new Workspace(store);
  workspaces.push(workspace);
  workspace.initialize();
  const id = store.get(selectedSessionAtom);
  const runtime = id ? workspace.runtimes.get(id) : undefined;
  if (!id || !runtime) throw new Error("No initial session.");
  return { workspace, store, id, runtime };
}
beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  for (const workspace of workspaces) workspace.history.suspend();
  workspaces.length = 0;
  vi.useRealTimers();
});

function recordedScreenshot() {
  const state = openWorkspace();
  const { store, id, runtime } = state;
  store.set(beginRunAtom, { sessionId: id, runId: "run-saved" });
  const context = store.set(beginOperationAtom, {
    sessionId: id,
    runId: "run-saved",
  });
  const event = eventFixture(context, { payload: { imageId: "image-saved" } });
  store.set(ingestEventAtom, {
    kind: "image",
    data: {
      ...context,
      id: "image-saved",
      mediaType: "image/png",
      data: "UNIQUE_BASE64_CAPTURE",
    },
  });
  store.set(ingestEventAtom, { kind: "event", data: event });
  store.set(finishRunAtom, { runId: "run-saved", outcome: "completed" });
  runtime.chat.messages = [
    {
      id: "answer-saved",
      role: "assistant",
      metadata: { sessionId: id, runId: "run-saved" },
      parts: [
        {
          type: "tool-computer",
          toolCallId: "call-1",
          state: "output-available",
          input: { action: "screenshot" },
          output: {
            type: "image",
            data: "UNIQUE_BASE64_CAPTURE",
            imageId: "image-saved",
          },
        },
      ],
    },
  ];
  store.set(sessionsAtom, {
    ...store.get(sessionsAtom),
    [id]: { ...store.get(sessionsAtom)[id], phase: "completed", unseen: true },
  });
  return { ...state, context, event };
}

describe("canonical history", () => {
  it("stores each capture once, restores history without cloud work, and rebuilds images only for the model request", () => {
    const { workspace, store, id, runtime, event } = recordedScreenshot();
    const other = workspace.create();
    workspace.history.flush();
    const saved = window.localStorage.getItem(STORAGE_KEY) ?? "";
    expect(saved.split("UNIQUE_BASE64_CAPTURE")).toHaveLength(2);
    expect(saved).not.toContain("streamUrl");
    expect(saved).not.toContain('"token"');
    workspace.history.suspend();
    const restored = openWorkspace();
    expect(restored.store.get(selectedSessionAtom)).toBe(other);
    expect(restored.store.get(sessionsAtom)[id].unseen).toBe(true);
    expect(restored.store.get(eventsAtom)[event.id]).toEqual(event);
    expect(restored.store.get(imagesAtom)).toEqual(store.get(imagesAtom));
    const restoredRuntime = restored.workspace.runtimes.get(id);
    if (!restoredRuntime) throw new Error("History was lost.");
    expect(restoredRuntime.chat.messages).toMatchObject([
      { parts: [{ output: { imageId: "image-saved", data: "" } }] },
    ]);
    expect(
      messagesForModel(
        restoredRuntime.chat.messages,
        id,
        restored.store.get(imagesAtom),
      ),
    ).toEqual(runtime.chat.messages);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("restores unfinished runs and tools as interrupted while preserving confirmed results", () => {
    const { workspace, store, id, runtime, event } = recordedScreenshot();
    store.set(beginRunAtom, { sessionId: id, runId: "interrupted-run" });
    const context = store.set(beginOperationAtom, {
      sessionId: id,
      runId: "interrupted-run",
    });
    store.set(ingestEventAtom, {
      kind: "event",
      data: eventFixture(context, {
        id: "pending",
        phase: "executing",
        status: "pending",
        endedAt: null,
        duration: null,
      }),
    });
    store.set(sessionsAtom, {
      ...store.get(sessionsAtom),
      [id]: { ...store.get(sessionsAtom)[id], phase: "running" },
    });
    runtime.chat.messages = [
      ...runtime.chat.messages,
      {
        id: "partial",
        role: "assistant",
        metadata: { sessionId: id, runId: "interrupted-run" },
        parts: [
          { type: "text", text: "Partial answer", state: "streaming" },
          {
            type: "tool-bash",
            toolCallId: "pending-call",
            state: "input-streaming",
            input: { command: "echo" },
          },
        ],
      },
    ];
    workspace.history.flush();
    workspace.history.suspend();
    const restored = openWorkspace();
    expect(restored.store.get(sessionsAtom)[id].phase).toBe("interrupted");
    expect(restored.store.get(eventsAtom).pending).toMatchObject({
      phase: "failed",
      duration: null,
      error: { code: "interrupted" },
    });
    expect(restored.store.get(eventsAtom)[event.id]).toEqual(event);
    expect(restored.runtime.chat.messages.at(-1)).toMatchObject({
      parts: [
        { text: "Partial answer", state: "done" },
        {
          state: "output-error",
          errorText: expect.stringContaining("interrupted"),
        },
      ],
    });
    expect(restored.store.get(capacityAtom)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  for (const raw of [
    "broken json",
    '{"version":99}',
    '{"version":1,"sessions":[]}',
  ]) {
    it(`preserves malformed or unsupported saved data until explicit replacement: ${raw}`, () => {
      vi.useFakeTimers();
      window.localStorage.setItem(STORAGE_KEY, raw);
      const { workspace, store, runtime } = openWorkspace();
      store.set(runtime.draft, "Unsaved work");
      workspace.history.schedule();
      vi.advanceTimersByTime(1000);
      workspace.history.flush();
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
      expect(store.get(storageStateAtom).status).toBe("blocked");
      workspace.history.replaceUnreadable();
      expect(store.get(storageStateAtom).status).toBe("saved");
      expect(window.localStorage.getItem(STORAGE_KEY)).toContain(
        "Unsaved work",
      );
    });
  }
  it("keeps the previous snapshot on quota failure and prevents a delayed save from resurrecting deletion", () => {
    vi.useFakeTimers();
    const { workspace, store, id, runtime, context, event } =
      recordedScreenshot();
    workspace.history.flush();
    const before = window.localStorage.getItem(STORAGE_KEY);
    const writes = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("Full", "QuotaExceededError");
      });
    store.set(runtime.draft, "Unsaved draft");
    workspace.history.schedule();
    vi.advanceTimersByTime(500);
    expect(store.get(storageStateAtom).status).toBe("unsaved");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(before);
    workspace.remove(id);
    expect(store.get(storageStateAtom).message).toContain(
      "deletion has not been saved",
    );
    store.set(ingestEventAtom, {
      kind: "event",
      data: {
        ...event,
        id: "late-after-delete",
        operationId: context.operationId,
      },
    });
    expect(store.get(eventsAtom)).toEqual({});
    expect(store.get(imagesAtom)).toEqual({});
    expect(workspace.runtimes.has(id)).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(before);
    writes.mockRestore();
    workspace.history.schedule();
    workspace.history.flush();
    vi.advanceTimersByTime(1000);
    expect(store.get(storageStateAtom).status).toBe("saved");
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toContain(id);
    workspace.history.suspend();
    expect(openWorkspace().workspace.runtimes.has(id)).toBe(false);
  });
  it("coalesces token-driven saves to 500 ms and snapshots current SDK messages", () => {
    vi.useFakeTimers();
    const { workspace, runtime } = openWorkspace();
    const writes = vi.spyOn(Storage.prototype, "setItem");
    for (const text of ["First", "Second", "Latest"]) {
      runtime.chat.messages = [
        { id: "text", role: "assistant", parts: [{ type: "text", text }] },
      ];
      workspace.history.schedule();
    }
    vi.advanceTimersByTime(499);
    expect(writes).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(writes).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain("Latest");
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toContain("First");
  });
  it("rejects a capture reference owned by another session without overwriting the original data", () => {
    const { workspace, id } = recordedScreenshot();
    workspace.history.flush();
    workspace.history.suspend();
    const original = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "{}",
    );
    original.images[0].sessionId = "wrong-session";
    const raw = JSON.stringify(original);
    window.localStorage.setItem(STORAGE_KEY, raw);
    const restored = openWorkspace();
    expect(restored.store.get(storageStateAtom).status).toBe("blocked");
    expect(restored.workspace.runtimes.has(id)).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });
});

it("reconnects an uncertain desktop using the existing lease and never silently creates another", async () => {
  vi.useFakeTimers();
  const store = createStore();
  const desktop = new SessionDesktop(store, "session-1", vi.fn(), vi.fn());
  const connection = {
    id: "desktop-1",
    token: "lease-1",
    streamUrl: "https://desktop.e2b.app",
    expiresAt: Date.now() + 5000,
  };
  const network = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      operationResult({ kind: "desktop", data: connection }),
    )
    .mockResolvedValueOnce(
      Response.json({ error: "Temporary connection failure" }, { status: 502 }),
    )
    .mockResolvedValueOnce(
      operationResult({ kind: "desktop", data: connection }),
    );
  vi.stubGlobal("fetch", network);
  await desktop.prepare();
  await expect(desktop.prepare("desktop", null, true)).rejects.toThrow(
    "Temporary connection failure",
  );
  expect(store.get(desktop.state).connection?.id).toBe(connection.id);
  await desktop.prepare();
  expect(JSON.parse(String(network.mock.calls[1][1]?.body)).token).toBe(
    "lease-1",
  );
  expect(JSON.parse(String(network.mock.calls[2][1]?.body)).token).toBe(
    "lease-1",
  );
  vi.advanceTimersByTime(5000);
  expect(store.get(desktop.state).phase).toBe("expired");
});

it("blocks reuse after unconfirmed cleanup until the finite lease expires", async () => {
  vi.useFakeTimers();
  const store = createStore();
  const warn = vi.fn();
  const desktop = new SessionDesktop(store, "session-1", vi.fn(), warn);
  const connection = {
    id: "desktop-1",
    token: "lease-1",
    streamUrl: "https://desktop.e2b.app",
    expiresAt: Date.now() + 5000,
  };
  const network = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      operationResult({ kind: "desktop", data: connection }),
    )
    .mockResolvedValueOnce(
      Response.json({ error: "Unavailable" }, { status: 502 }),
    );
  vi.stubGlobal("fetch", network);
  await desktop.prepare();
  expect(await desktop.end()).toBe(false);
  await expect(desktop.prepare()).rejects.toThrow("End the previous desktop");
  expect(network).toHaveBeenCalledTimes(2);
  expect(warn).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(5000);
  network.mockResolvedValueOnce(
    operationResult({
      kind: "desktop",
      data: { ...connection, id: "desktop-2", expiresAt: Date.now() + 5000 },
    }),
  );
  await desktop.prepare();
  expect(
    JSON.parse(String(network.mock.calls[2][1]?.body)).token,
  ).toBeUndefined();
});

it("removes a preparing session, rejects late events, and keeps cleanup failure visible outside it", async () => {
  const { workspace, store, id } = openWorkspace();
  let resolveDesktop!: (response: Response) => void;
  const network = vi.fn<typeof fetch>().mockImplementation((url) =>
    url === "/api/desktop"
      ? new Promise((resolve) => {
          resolveDesktop = resolve;
        })
      : Promise.resolve(
          Response.json({ error: "Cleanup unavailable" }, { status: 502 }),
        ),
  );
  vi.stubGlobal("fetch", network);
  const running = workspace.submit(id, "Task A");
  const scope = eventContextSchema.parse(
    JSON.parse(String(network.mock.calls[0][1]?.body)).context,
  );
  const other = workspace.create();
  const otherRuntime = workspace.runtimes.get(other);
  if (!otherRuntime) throw new Error("Missing session B.");
  store.set(otherRuntime.draft, "Keep B's draft");
  workspace.remove(id);
  await vi.waitFor(() => expect(store.get(capacityAtom)).toBeNull());
  expect(network.mock.calls[0][1]?.signal?.aborted).toBe(true);
  resolveDesktop(
    operationResult({
      kind: "desktop",
      data: {
        id: "late-desktop",
        token: "late-lease",
        streamUrl: "https://late.e2b.app",
        expiresAt: Date.now() + 300000,
      },
    }),
  );
  await running;
  await vi.waitFor(() =>
    expect(store.get(cleanupWarningAtom)).toContain("could not be confirmed"),
  );
  store.set(ingestEventAtom, { kind: "event", data: eventFixture(scope) });
  expect(store.get(eventsAtom)).toEqual({});
  expect(store.get(selectedSessionAtom)).toBe(other);
  expect(store.get(otherRuntime.draft)).toBe("Keep B's draft");
  expect(workspace.runtimes.has(id)).toBe(false);
  workspace.history.flush();
  expect(window.localStorage.getItem(STORAGE_KEY)).not.toContain(id);
  expect(
    network.mock.calls.filter(([url]) => url === "/api/chat"),
  ).toHaveLength(0);
});

function taskNetwork() {
  let desktopCount = 0;
  return vi.fn<typeof fetch>().mockImplementation((url, init) => {
    const body = JSON.parse(String(init?.body));
    const context = eventContextSchema.parse(body.context);
    if (url === "/api/desktop")
      return Promise.resolve(
        operationResult({
          kind: "desktop",
          data: {
            id: `desktop-${++desktopCount}`,
            token: `lease-${desktopCount}`,
            streamUrl: `https://desktop-${desktopCount}.e2b.app`,
            expiresAt: Date.now() + 300000,
          },
        }),
      );
    if (url === "/api/kill-desktop")
      return Promise.resolve(
        operationResult({ kind: "ended", data: { stopped: true } }),
      );
    const chunks: UIMessageChunk[] = [
      {
        type: "start",
        messageId: crypto.randomUUID(),
        messageMetadata: { sessionId: context.sessionId, runId: context.runId },
      },
      { type: "text-start", id: "answer" },
      { type: "text-delta", id: "answer", delta: "Task complete" },
      { type: "text-end", id: "answer" },
      { type: "finish", finishReason: "stop" },
    ];
    return Promise.resolve(
      createUIMessageStreamResponse({
        stream: new ReadableStream<UIMessageChunk>({
          start(controller) {
            for (const chunk of chunks) controller.enqueue(chunk);
            controller.close();
          },
        }),
      }),
    );
  });
}

it("uses separate desktops for sessions, reuses a valid lease, and identifies a fresh environment on retry", async () => {
  vi.useFakeTimers();
  const { workspace, id, runtime } = openWorkspace();
  const network = taskNetwork();
  vi.stubGlobal("fetch", network);
  await workspace.submit(id, "First A task");
  await workspace.submit(id, "Follow-up A task");
  expect(
    network.mock.calls.filter(([url]) => url === "/api/desktop"),
  ).toHaveLength(1);
  const other = workspace.create();
  await workspace.submit(other, "B task");
  expect(
    network.mock.calls.filter(([url]) => url === "/api/desktop"),
  ).toHaveLength(2);
  await runtime.desktop.end();
  await workspace.submit(id, "A on a new desktop");
  const requests = network.mock.calls
    .filter(([url]) => url === "/api/chat")
    .map(([, init]) => JSON.parse(String(init?.body)));
  expect(requests.map((request) => request.token)).toEqual([
    "lease-1",
    "lease-1",
    "lease-2",
    "lease-3",
  ]);
  expect(requests.map((request) => request.freshDesktop)).toEqual([
    false,
    false,
    false,
    true,
  ]);
  expect(new Set(requests.map((request) => request.context.runId)).size).toBe(
    4,
  );
  expect(
    requests
      .at(-1)
      .messages.every(
        (message: { metadata: { sessionId: string } }) =>
          message.metadata.sessionId === id,
      ),
  ).toBe(true);
});

it("retains the new-result indicator until the latest result is viewed in a visible tab", async () => {
  vi.useFakeTimers();
  const { workspace, store, id } = openWorkspace();
  vi.stubGlobal("fetch", taskNetwork());
  const visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockReturnValue("hidden");
  workspace.viewLatest(id, true);
  await workspace.submit(id, "Background result");
  expect(store.get(sessionsAtom)[id].unseen).toBe(true);
  workspace.markViewed();
  expect(store.get(sessionsAtom)[id].unseen).toBe(true);
  visibility.mockReturnValue("visible");
  workspace.viewLatest(id, false);
  workspace.markViewed();
  expect(store.get(sessionsAtom)[id].unseen).toBe(true);
  workspace.viewLatest(id, true);
  expect(store.get(sessionsAtom)[id].unseen).toBe(false);
});

it("keeps an exiting task interrupted after the SDK abort callback settles", async () => {
  const { workspace, store, id } = openWorkspace();
  const ordinary = taskNetwork();
  const network = vi.fn<typeof fetch>().mockImplementation((url, init) => {
    if (url !== "/api/chat") return ordinary(url, init);
    return new Promise((_resolve, reject) => {
      init?.signal?.addEventListener(
        "abort",
        () => reject(new DOMException("Aborted", "AbortError")),
        { once: true },
      );
    });
  });
  vi.stubGlobal("fetch", network);
  Object.defineProperty(navigator, "sendBeacon", {
    value: vi.fn().mockReturnValue(true),
    configurable: true,
  });
  const running = workspace.submit(id, "Keep partial history");
  await vi.waitFor(() =>
    expect(network.mock.calls.some(([url]) => url === "/api/chat")).toBe(true),
  );
  workspace.pageExit();
  await running;
  expect(store.get(sessionsAtom)[id].phase).toBe("interrupted");
  expect(store.get(capacityAtom)).toBeNull();
  expect(navigator.sendBeacon).toHaveBeenCalledOnce();
  expect(window.localStorage.getItem(STORAGE_KEY)).toContain(
    '"phase":"interrupted"',
  );
  expect(window.localStorage.getItem(STORAGE_KEY)).not.toContain(
    '"phase":"completed"',
  );
});
