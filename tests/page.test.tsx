// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createUIMessageStreamResponse, type UIMessageChunk } from "ai";
import { eventFixture, operationResult } from "./event-fixtures";
import Chat from "@/app/page";
import { eventContextSchema } from "@/lib/events/schema";

const viewerCommits = vi.hoisted(() => vi.fn());
vi.mock("@/components/desktop-viewer", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/desktop-viewer")>();
  const { Profiler } = await import("react");
  return {
    DesktopViewer: (props: { streamUrl: string }) => (
      <Profiler id="desktop-viewer" onRender={viewerCommits}>
        <actual.DesktopViewer {...props} />
      </Profiler>
    ),
  };
});

const desktop = {
  id: "desktop-1",
  token: "test-desktop-token",
  expiresAt: Date.now() + 300_000,
  streamUrl: "https://desktop.e2b.app",
};
beforeEach(() => {
  window.localStorage.clear();
  // JSDOM does not implement the dialog top layer; real focus behavior is browser-tested.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  Object.assign(Element.prototype, { scrollIntoView: vi.fn() });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  // JSDOM has no layout; a zero-sized divider otherwise intercepts every pointer event.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return this.hasAttribute("data-resize-handle")
        ? new DOMRect(600, 0, 4, 800)
        : new DOMRect(0, 0, 500, 800);
    },
  );
});
afterEach(cleanup);

describe("page preparation and recovery", () => {
  it("does not create a desktop or call the model on mount, including StrictMode", () => {
    render(
      <StrictMode>
        <Chat />
      </StrictMode>,
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Start desktop" })).toBeDefined();
    expect(screen.queryByTitle("Remote desktop")).toBeNull();
  });
  it("ends loading, keeps the draft, and permits retry after desktop failure", async () => {
    const user = userEvent.setup();
    const network = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ error: "Desktop could not start. Please retry." }),
          { status: 502 },
        ),
      );
    vi.stubGlobal("fetch", network);
    render(<Chat />);
    await user.type(
      screen.getByRole("textbox", { name: "Task" }),
      "Take a screenshot",
    );
    expect(screen.getByRole("textbox")).toHaveProperty(
      "value",
      "Take a screenshot",
    );
    expect(screen.getByRole("button", { name: "Send task" })).toHaveProperty(
      "disabled",
      false,
    );
    await user.click(screen.getByRole("button", { name: "Send task" }));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Desktop could not start. Please retry.",
    );
    expect(screen.getByRole("textbox")).toHaveProperty(
      "value",
      "Take a screenshot",
    );
    expect(screen.getByRole("button", { name: "Send task" })).toHaveProperty(
      "disabled",
      false,
    );
    network.mockResolvedValueOnce(
      operationResult({ kind: "desktop", data: desktop }),
    );
    await user.click(screen.getByRole("button", { name: "Start desktop" }));
    expect(await screen.findByTitle("Remote desktop")).toHaveProperty(
      "src",
      desktop.streamUrl + "/",
    );
    expect(network.mock.calls.every(([url]) => url === "/api/desktop")).toBe(
      true,
    );
  });
  it("shares preparation when Send is pressed while Start desktop is pending", async () => {
    const user = userEvent.setup();
    let resolveDesktop!: (response: Response) => void;
    const network = vi.fn<typeof fetch>().mockImplementation((url) =>
      url === "/api/desktop"
        ? new Promise((resolve) => {
            resolveDesktop = resolve;
          })
        : Promise.resolve(
            new Response(JSON.stringify({ error: "Test model error" }), {
              status: 502,
            }),
          ),
    );
    vi.stubGlobal("fetch", network);
    render(<Chat />);
    await user.click(screen.getByRole("button", { name: "Start desktop" }));
    await user.type(screen.getByRole("textbox"), "Take a screenshot{Enter}");
    expect(
      network.mock.calls.filter(([url]) => url === "/api/desktop"),
    ).toHaveLength(1);
    resolveDesktop(operationResult({ kind: "desktop", data: desktop }));
    await waitFor(() =>
      expect(
        network.mock.calls.filter(([url]) => url === "/api/chat"),
      ).toHaveLength(1),
    );
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Test model errorEdit and retry",
    );
  });
  it("renders progressive text and a failed tool, then allows a new task", async () => {
    const user = userEvent.setup();
    let writer!: ReadableStreamDefaultController<UIMessageChunk>;
    const response = createUIMessageStreamResponse({
      stream: new ReadableStream<UIMessageChunk>({
        start(controller) {
          writer = controller;
        },
      }),
    });
    const network = vi
      .fn<typeof fetch>()
      .mockImplementation((url) =>
        Promise.resolve(
          url === "/api/desktop"
            ? operationResult({ kind: "desktop", data: desktop })
            : url === "/api/kill-desktop"
              ? operationResult({ kind: "ended", data: { stopped: true } })
              : response,
        ),
      );
    vi.stubGlobal("fetch", network);
    render(<Chat />);
    await user.type(screen.getByRole("textbox"), "Take a screenshot");
    await user.click(screen.getByRole("button", { name: "Send task" }));
    await waitFor(() => expect(network).toHaveBeenCalledTimes(2));
    writer.enqueue({ type: "start", messageId: "assistant-1" });
    writer.enqueue({ type: "text-start", id: "text-1" });
    writer.enqueue({
      type: "text-delta",
      id: "text-1",
      delta: "Checking the desktop",
    });
    expect(await screen.findByText("Checking the desktop")).toBeDefined();
    expect(screen.getByRole("button", { name: "Stop task" })).toBeDefined();
    writer.enqueue({ type: "text-end", id: "text-1" });
    writer.enqueue({
      type: "tool-input-available",
      toolName: "computer",
      toolCallId: "call-1",
      input: { action: "screenshot" },
    });
    writer.enqueue({
      type: "tool-output-error",
      toolCallId: "call-1",
      errorText: "Screenshot failed. Please retry.",
    });
    writer.enqueue({ type: "finish", finishReason: "stop" });
    writer.close();
    expect(await screen.findByLabelText("screenshot: Failed")).toBeDefined();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Send task" })).toBeDefined(),
    );
    await user.type(screen.getByRole("textbox"), "Try the screenshot again");
    expect(screen.getByRole("button", { name: "Send task" })).toHaveProperty(
      "disabled",
      false,
    );
    expect(screen.queryByTitle("Remote desktop")).toBeNull();
    expect(
      network.mock.calls.some(([url]) => url === "/api/kill-desktop"),
    ).toBe(true);
    network.mockImplementation((url) =>
      Promise.resolve(
        url === "/api/desktop"
          ? operationResult({
              kind: "desktop",
              data: {
                ...desktop,
                id: "replacement",
                token: "replacement-token",
                expiresAt: Date.now() + 300_000,
                streamUrl: "https://replacement.e2b.app",
              },
            })
          : Response.json({ error: "Test request failure" }, { status: 502 }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Send task" }));
    await waitFor(() =>
      expect(
        network.mock.calls.filter(([url]) => url === "/api/chat"),
      ).toHaveLength(2),
    );
    const latest = network.mock.calls
      .filter(([url]) => url === "/api/chat")
      .at(-1);
    expect(JSON.parse(String(latest?.[1]?.body)).token).toBe(
      "replacement-token",
    );
  });
  it("ignores a late desktop response after Stop and keeps a subsequent attempt separate", async () => {
    const user = userEvent.setup();
    let resolveOld!: (response: Response) => void;
    const replacement = {
      ...desktop,
      id: "desktop-2",
      token: "token-2",
      expiresAt: Date.now() + 300_000,
      streamUrl: "https://second.e2b.app",
    };
    const network = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOld = resolve;
          }),
      )
      .mockResolvedValueOnce(
        operationResult({ kind: "desktop", data: replacement }),
      )
      .mockResolvedValueOnce(
        Response.json({ error: "Test model error" }, { status: 502 }),
      );
    vi.stubGlobal("fetch", network);
    render(<Chat />);
    await user.type(screen.getByRole("textbox"), "Take a screenshot");
    await user.click(screen.getByRole("button", { name: "Send task" }));
    await user.click(screen.getByRole("button", { name: "Stop task" }));
    expect(network.mock.calls[0][1]?.signal?.aborted).toBe(true);
    await user.click(screen.getByRole("button", { name: "Send task" }));
    await screen.findByRole("alert");
    await act(async () => {
      resolveOld(operationResult({ kind: "desktop", data: desktop }));
    });
    expect(screen.getByTitle("Remote desktop")).toHaveProperty(
      "src",
      replacement.streamUrl + "/",
    );
    expect(network).toHaveBeenCalledTimes(4);
    expect(network.mock.calls[3][0]).toBe("/api/kill-desktop");
    expect(JSON.parse(String(network.mock.calls[3][1]?.body)).token).toBe(
      desktop.token,
    );
    expect(JSON.parse(String(network.mock.calls[2][1]?.body)).token).toBe(
      replacement.token,
    );
    await user.click(screen.getByRole("button", { name: "Edit and retry" }));
    expect(screen.getByRole("textbox")).toHaveProperty(
      "value",
      "Take a screenshot",
    );
    expect(screen.getByRole("button", { name: "Send task" })).toHaveProperty(
      "disabled",
      false,
    );
  });
});

it("isolates viewer commits from streamed text, tool events, debug and capture selection", async () => {
  const user = userEvent.setup();
  let writer!: ReadableStreamDefaultController<UIMessageChunk>;
  const response = createUIMessageStreamResponse({
    stream: new ReadableStream<UIMessageChunk>({
      start(controller) {
        writer = controller;
      },
    }),
  });
  const network = vi
    .fn<typeof fetch>()
    .mockImplementation((url) =>
      Promise.resolve(
        url === "/api/desktop"
          ? operationResult({ kind: "desktop", data: desktop })
          : response,
      ),
    );
  vi.stubGlobal("fetch", network);
  render(<Chat />);
  await user.click(screen.getByRole("button", { name: "Start desktop" }));
  const frame = await screen.findByTitle("Remote desktop");
  fireEvent.load(frame);
  const baseline = viewerCommits.mock.calls.length;
  await user.type(screen.getByRole("textbox"), "Capture the desktop{Enter}");
  await waitFor(() => expect(network).toHaveBeenCalledTimes(2));
  const body: unknown = JSON.parse(String(network.mock.calls[1][1]?.body));
  const scope = eventContextSchema.parse(
    body && typeof body === "object" && "context" in body
      ? body.context
      : undefined,
  );
  const complete = eventFixture(scope, { payload: { imageId: "capture-1" } });
  writer.enqueue({
    type: "start",
    messageId: "measured-answer",
    messageMetadata: { sessionId: scope.sessionId, runId: scope.runId },
  });
  writer.enqueue({ type: "text-start", id: "reason" });
  let streamedText = "";
  for (const delta of ["Inspecting", " the", " desktop"]) {
    writer.enqueue({ type: "text-delta", id: "reason", delta });
    streamedText += delta;
    await screen.findByText(streamedText, { exact: true });
  }
  writer.enqueue({ type: "text-end", id: "reason" });
  writer.enqueue({
    type: "tool-input-available",
    toolName: "computer",
    toolCallId: "call-1",
    input: { action: "screenshot" },
  });
  writer.enqueue({
    type: "data-event",
    transient: true,
    data: {
      ...complete,
      phase: "executing",
      status: "pending",
      endedAt: null,
      duration: null,
    },
  });
  expect(await screen.findByLabelText("screenshot: Running")).toBeDefined();
  expect(screen.getByText(/elapsed \(estimated\)/)).toBeDefined();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1100));
  });
  expect(viewerCommits.mock.calls.length - baseline).toBe(0);
  writer.enqueue({
    type: "data-image",
    transient: true,
    data: {
      id: "capture-1",
      sessionId: scope.sessionId,
      runId: scope.runId,
      operationId: scope.operationId,
      mediaType: "image/png",
      data: "test-image",
    },
  });
  writer.enqueue({ type: "data-event", transient: true, data: complete });
  writer.enqueue({
    type: "tool-output-available",
    toolCallId: "call-1",
    output: { type: "image", imageId: "capture-1", data: "test-image" },
  });
  expect(await screen.findByLabelText("screenshot: Complete")).toBeDefined();
  await user.click(screen.getByText("Debug · 1 events"));
  await user.click(
    screen.getByRole("button", { name: "Inspect screenshot event" }),
  );
  expect(screen.getByAltText("Selected historical screenshot")).toBeDefined();
  expect(screen.getByTitle("Remote desktop")).toBe(frame);
  expect(viewerCommits.mock.calls.length - baseline).toBe(0);
  writer.enqueue({ type: "finish", finishReason: "stop" });
  writer.close();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Send task" })).toBeDefined(),
  );
  expect(viewerCommits.mock.calls.length - baseline).toBe(0);
});

it("reloads the viewer after an explicit reconnect even when its URL is unchanged", async () => {
  const user = userEvent.setup();
  const network = vi
    .fn<typeof fetch>()
    .mockImplementation(() =>
      Promise.resolve(operationResult({ kind: "desktop", data: desktop })),
    );
  vi.stubGlobal("fetch", network);
  render(<Chat />);
  await user.click(screen.getByRole("button", { name: "Start desktop" }));
  const original = await screen.findByTitle("Remote desktop");
  fireEvent.load(original);
  await user.click(screen.getByRole("button", { name: "Reconnect desktop" }));
  await waitFor(() =>
    expect(screen.getByTitle("Remote desktop")).not.toBe(original),
  );
  expect(original.isConnected).toBe(false);
  expect(screen.getByTitle("Remote desktop").getAttribute("src")).toBe(
    desktop.streamUrl,
  );
  expect(JSON.parse(String(network.mock.calls[1][1]?.body)).token).toBe(
    desktop.token,
  );
});

it("keeps A running while B is editable, routes completion to A, and preserves B's draft", async () => {
  const user = userEvent.setup();
  let writer!: ReadableStreamDefaultController<UIMessageChunk>;
  const stream = createUIMessageStreamResponse({
    stream: new ReadableStream<UIMessageChunk>({
      start(controller) {
        writer = controller;
      },
    }),
  });
  const network = vi
    .fn<typeof fetch>()
    .mockImplementation((url) =>
      Promise.resolve(
        url === "/api/desktop"
          ? operationResult({ kind: "desktop", data: desktop })
          : stream,
      ),
    );
  vi.stubGlobal("fetch", network);
  render(<Chat />);
  await user.type(screen.getByRole("textbox"), "Weather in Dubai{Enter}");
  await waitFor(() => expect(network).toHaveBeenCalledTimes(2));
  const scope = eventContextSchema.parse(
    JSON.parse(String(network.mock.calls[1][1]?.body)).context,
  );
  writer.enqueue({
    type: "start",
    messageId: "answer-a",
    messageMetadata: { sessionId: scope.sessionId, runId: scope.runId },
  });
  await user.click(screen.getByRole("button", { name: "Sessions" }));
  expect(screen.getByLabelText("Task running")).toBeDefined();
  await user.click(screen.getByRole("button", { name: "New session" }));
  await user.type(screen.getByRole("textbox"), "Look up flights later");
  expect(screen.getByRole("button", { name: "Send task" })).toHaveProperty(
    "disabled",
    true,
  );
  expect(network).toHaveBeenCalledTimes(2);
  writer.enqueue({ type: "text-start", id: "answer" });
  writer.enqueue({
    type: "text-delta",
    id: "answer",
    delta: "A's weather result",
  });
  writer.enqueue({ type: "text-end", id: "answer" });
  writer.enqueue({ type: "finish", finishReason: "stop" });
  writer.close();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Send task" })).toHaveProperty(
      "disabled",
      false,
    ),
  );
  expect(screen.queryByText("A's weather result")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Sessions" }));
  expect(screen.getByLabelText("New result")).toBeDefined();
  await user.click(
    screen.getByRole("button", { name: "Open session Weather in Dubai" }),
  );
  expect(await screen.findByText("A's weather result")).toBeDefined();
  await user.click(screen.getByRole("button", { name: "Sessions" }));
  expect(screen.queryByLabelText("New result")).toBeNull();
  await user.click(
    screen.getByRole("button", { name: "Open session New session" }),
  );
  expect(screen.getByRole("textbox")).toHaveProperty(
    "value",
    "Look up flights later",
  );
});
