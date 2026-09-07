import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { APICallError, simulateReadableStream } from "ai";
import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { z } from "zod";
import { eventUpdateSchema, type EventUpdate } from "@/lib/events/schema";
import { context } from "./event-fixtures";
import { POST } from "@/app/api/chat/route";
import { createDesktopToken } from "@/lib/server/desktop-token";

const mocks = vi.hoisted(() => ({
  model: vi.fn(),
  screenshot: vi.fn(),
  command: vi.fn(),
  connect: vi.fn(),
}));
vi.mock("@/lib/server/model", () => ({ getModel: mocks.model }));
vi.mock("@e2b/desktop", () => ({ Sandbox: { connect: mocks.connect } }));
const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};
const finish = (
  unified: "stop" | "tool-calls" | "length",
): LanguageModelV4StreamPart => ({
  type: "finish",
  finishReason: { unified, raw: undefined },
  usage,
});
const textParts: LanguageModelV4StreamPart[] = [
  { type: "stream-start", warnings: [] },
  { type: "text-start", id: "text-1" },
  { type: "text-delta", id: "text-1", delta: "Task " },
  { type: "text-delta", id: "text-1", delta: "complete." },
  { type: "text-end", id: "text-1" },
  finish("stop"),
];
const toolParts = (
  toolName: string,
  input: object,
): LanguageModelV4StreamPart[] => [
  { type: "stream-start", warnings: [] },
  {
    type: "tool-call",
    toolCallId: "call-1",
    toolName,
    input: JSON.stringify(input),
  },
  finish("tool-calls"),
];
function model(...steps: LanguageModelV4StreamPart[][]) {
  const mock = new MockLanguageModelV4({
    doStream: steps.map((chunks) => ({
      stream: simulateReadableStream({ chunks }),
    })),
  });
  mocks.model.mockReturnValue(mock);
  return mock;
}
function request(
  messages: unknown = [
    {
      id: "user-1",
      role: "user",
      parts: [{ type: "text", text: "Take a screenshot" }],
    },
  ],
) {
  return new Request("http://localhost/api/chat", {
    method: "POST",
    body: JSON.stringify({
      context,
      token: createDesktopToken("desktop-1", context.sessionId),
      messages,
    }),
  });
}
beforeEach(() => {
  vi.stubEnv("AI_SERVICES_ENABLED", "true");
  mocks.model.mockReset();
  mocks.screenshot.mockReset();
  mocks.command.mockReset();
  mocks.connect.mockReset();
  mocks.connect.mockResolvedValue({
    isRunning: async () => true,
    screenshot: mocks.screenshot,
    commands: { run: mocks.command },
  });
});

describe("actual SDK streaming with simulated model and desktop", () => {
  it("keeps every serialized model step within the forwarding service output limit", async () => {
    const { getModel } = await vi.importActual<
      typeof import("@/lib/server/model")
    >("@/lib/server/model");
    mocks.model.mockImplementation(getModel);
    mocks.screenshot.mockResolvedValue(new Uint8Array([1, 2, 3]));
    const outputLimits: number[] = [];
    const network = vi.fn<typeof fetch>(async (_url, options) => {
      const body = z
        .object({ max_tokens: z.number() })
        .parse(JSON.parse(String(options?.body)));
      outputLimits.push(body.max_tokens);
      if (body.max_tokens > 64_000)
        return Response.json(
          {
            error: {
              type: "invalid_request_error",
              message: `max_tokens: ${body.max_tokens} > 64000, which is the maximum allowed number of output tokens for claude-sonnet-4-6`,
            },
          },
          { status: 400 },
        );
      const screenshotStep = outputLimits.length === 1;
      const parts = [
        {
          type: "message_start",
          message: {
            id: "response-1",
            type: "message",
            role: "assistant",
            model: "claude-sonnet-4-6",
            content: [],
            usage: { input_tokens: 1, output_tokens: 0 },
          },
        },
        {
          type: "content_block_start",
          index: 0,
          content_block: screenshotStep
            ? { type: "tool_use", id: "call-1", name: "computer", input: {} }
            : { type: "text", text: "" },
        },
        {
          type: "content_block_delta",
          index: 0,
          delta: screenshotStep
            ? { type: "input_json_delta", partial_json: '{"action":"screenshot"}' }
            : { type: "text_delta", text: "Accepted" },
        },
        { type: "content_block_stop", index: 0 },
        {
          type: "message_delta",
          delta: {
            stop_reason: screenshotStep ? "tool_use" : "end_turn",
            stop_sequence: null,
          },
          usage: { output_tokens: 1 },
        },
        { type: "message_stop" },
      ];
      return new Response(
        parts
          .map((part) => `event: ${part.type}\ndata: ${JSON.stringify(part)}\n\n`)
          .join(""),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    });
    vi.stubGlobal("fetch", network);
    const stream = await (await POST(request())).text();
    expect(stream).not.toContain("The model request failed");
    expect(stream).toContain('"delta":"Accepted"');
    expect(outputLimits).toEqual([4096, 4096]);
    expect(mocks.screenshot).toHaveBeenCalledTimes(1);
  });

  it("reports an output cutoff without treating the partial answer as completed", async () => {
    model([...textParts.slice(0, -1), finish("length")]);
    const stream = await (await POST(request())).text();
    expect(stream).toContain("The model reached its response length limit");
    expect(stream).toContain('"delta":"Task "');
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("streams text using the UI protocol", async () => {
    model(textParts);
    const response = await POST(request());
    expect(response.status).toBe(200);
    const stream = await response.text();
    expect(stream).toContain('"delta":"Task "');
    expect(stream).toContain('"delta":"complete."');
    expect(stream).toContain("[DONE]");
    expect(mocks.connect).not.toHaveBeenCalled();
  });
  it("executes a screenshot and returns image content to the next model step", async () => {
    mocks.screenshot.mockResolvedValue(new Uint8Array([1, 2, 3]));
    const provider = model(
      toolParts("computer", { action: "screenshot" }),
      textParts,
    );
    const stream = await (await POST(request())).text();
    expect(stream).toContain('"type":"tool-output-available"');
    expect(stream).toContain('"data":"AQID"');
    expect(provider.doStreamCalls).toHaveLength(2);
    expect(JSON.stringify(provider.doStreamCalls[1].prompt)).toContain("AQID");
    expect(JSON.stringify(provider.doStreamCalls[1].prompt)).toContain(
      "image/png",
    );
    expect(mocks.screenshot).toHaveBeenCalledTimes(1);
  });
  it("shares one connection across computer and Bash steps, but not across requests", async () => {
    mocks.screenshot.mockResolvedValue(new Uint8Array([1, 2, 3]));
    mocks.command.mockResolvedValue({ stdout: "ok", stderr: "", exitCode: 0 });
    for (let run = 1; run <= 2; run++) {
      model(
        toolParts("computer", { action: "screenshot" }),
        toolParts("bash", { command: "echo ok" }),
        textParts,
      );
      const stream = await (await POST(request())).text();
      expect(stream).toContain('"delta":"complete."');
      expect(mocks.connect).toHaveBeenCalledTimes(run);
      expect(mocks.command).toHaveBeenCalledTimes(run);
    }
  });
  it("rejects a later action after the connected desktop lease expires", async () => {
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    mocks.screenshot.mockImplementation(async () => {
      clock.mockReturnValue(now + 300_001);
      return new Uint8Array([1, 2, 3]);
    });
    model(
      toolParts("computer", { action: "screenshot" }),
      toolParts("bash", { command: "echo too late" }),
    );
    const stream = await (await POST(request())).text();
    expect(stream).toContain('"type":"tool-output-error"');
    expect(mocks.connect).toHaveBeenCalledTimes(1);
    expect(mocks.command).not.toHaveBeenCalled();
  });
  it("emits a failed screenshot and stops the loop without replaying it", async () => {
    mocks.screenshot.mockRejectedValue(new Error("private service detail"));
    const provider = model(toolParts("computer", { action: "screenshot" }));
    const stream = await (await POST(request())).text();
    expect(stream).toContain('"type":"tool-output-error"');
    expect(stream).toContain("screenshot failed");
    expect(stream).not.toContain("private service detail");
    expect(stream).not.toContain('"type":"tool-output-available"');
    expect(provider.doStreamCalls).toHaveLength(1);
  });
  it.each([true, false])(
    "reports Bash success or failure truthfully: success=%s",
    async (success) => {
      mocks.command.mockResolvedValue({
        stdout: success ? "hello" : "",
        stderr: success ? "" : "bad command",
        exitCode: success ? 0 : 1,
      });
      model(
        ...(success
          ? [toolParts("bash", { command: "echo hello" }), textParts]
          : [toolParts("bash", { command: "false" })]),
      );
      const stream = await (await POST(request())).text();
      expect(stream).toContain(
        success
          ? '"type":"tool-output-available"'
          : '"type":"tool-output-error"',
      );
      if (success) expect(stream).toContain("hello");
    },
  );
  it("sanitizes provider errors instead of exposing service details", async () => {
    const provider = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error("secret-provider-response");
      },
    });
    mocks.model.mockReturnValue(provider);
    const stream = await (await POST(request())).text();
    expect(stream).toContain("The model request failed");
    expect(stream).not.toContain("secret-provider-response");
  });
  it("identifies a rejected computer protocol without exposing provider credentials or response bodies", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.model.mockReturnValue(
      new MockLanguageModelV4({
        doStream: async () => {
          throw new APICallError({
            message: "Bad Request",
            url: "https://provider.example/v1/messages",
            statusCode: 400,
            requestBodyValues: { privateValue: "secret-request" },
            responseHeaders: { "set-cookie": "secret-cookie" },
            responseBody:
              "tools.0: Input tag 'computer_20251124' does not match any of the expected tags. secret-response",
          });
        },
      }),
    );
    const stream = await (await POST(request())).text();
    expect(stream).toContain("The model service rejected the configured tools");
    expect(stream).not.toContain("secret-");
    expect(log).toHaveBeenCalledWith("Model request failed", {
      name: "AI_APICallError",
      status: 400,
    });
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret-");
    expect(mocks.connect).not.toHaveBeenCalled();
  });
  it("rejects malformed messages before a model call", async () => {
    const provider = model(textParts);
    expect(
      (await POST(request([{ role: "invented", parts: [] }]))).status,
    ).toBe(400);
    expect(provider.doStreamCalls).toHaveLength(0);
  });
  it.each([null, { type: "image", data: 123 }])(
    "rejects malformed historical tool results: %j",
    async (output) => {
      const provider = model(textParts);
      const response = await POST(
        request([
          {
            id: "assistant-old",
            role: "assistant",
            parts: [
              {
                type: "tool-computer",
                toolCallId: "old-call",
                state: "output-available",
                input: { action: "screenshot" },
                output,
              },
            ],
          },
        ]),
      );
      expect(response.status).toBe(400);
      expect(provider.doStreamCalls).toHaveLength(0);
    },
  );
  it("explains reaching the step limit without silently reporting success", async () => {
    mocks.screenshot.mockResolvedValue(new Uint8Array([1, 2, 3]));
    const provider = model(
      ...Array.from({ length: 30 }, (_, index) =>
        toolParts("computer", { action: "screenshot" }).map((part) =>
          part.type === "tool-call"
            ? { ...part, toolCallId: `call-${index}` }
            : part,
        ),
      ),
    );
    const stream = await (await POST(request())).text();
    expect(stream).toContain("30-step limit");
    expect(provider.doStreamCalls).toHaveLength(30);
  });
  it("turns the server time limit into an explicit recoverable error", async () => {
    const timeout = new AbortController();
    const timeoutFactory = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(timeout.signal);
    {
      const provider = new MockLanguageModelV4({
        doStream: async ({ abortSignal }) => ({
          stream: new ReadableStream<LanguageModelV4StreamPart>({
            start(controller) {
              controller.enqueue({ type: "stream-start", warnings: [] });
              abortSignal?.addEventListener(
                "abort",
                () => controller.error(abortSignal.reason),
                { once: true },
              );
            },
          }),
        }),
      });
      mocks.model.mockReturnValue(provider);
      const text = (await POST(request())).text();
      await vi.waitFor(() => expect(provider.doStreamCalls).toHaveLength(1));
      expect(timeoutFactory).toHaveBeenCalledWith(280_000);
      timeout.abort(new DOMException("Total timeout exceeded", "TimeoutError"));
      expect(await text).toContain("time limit");
    }
  });
});

function streamEvents(text: string): EventUpdate[] {
  return text.split("\n").flatMap((line) => {
    if (!line.startsWith("data: {") || !line.includes('"type":"data-'))
      return [];
    const chunk = z
      .object({ type: z.string(), data: z.unknown() })
      .parse(JSON.parse(line.slice(6)));
    return [
      eventUpdateSchema.parse({ kind: chunk.type.slice(5), data: chunk.data }),
    ];
  });
}

describe("streamed event integration", () => {
  it("publishes pending tool and VM events before an operation resolves, then shares the screenshot resource", async () => {
    let release!: (value: Uint8Array) => void;
    mocks.screenshot.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    model(toolParts("computer", { action: "screenshot" }), textParts);
    const response = await POST(request());
    if (!response.body) throw new Error("Expected a streaming body");
    let received = "";
    const consumed = (async () => {
      const reader = response
        .body!.pipeThrough(new TextDecoderStream())
        .getReader();
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        received += chunk.value;
      }
      reader.releaseLock();
    })();
    await vi.waitFor(() =>
      expect(
        streamEvents(received).some(
          (update) =>
            update.kind === "event" &&
            update.data.source === "vm" &&
            update.data.type === "screenshot" &&
            update.data.phase === "executing",
        ),
      ).toBe(true),
    );
    expect(received).not.toContain('"type":"tool-output-available"');
    release(new Uint8Array([1, 2, 3]));
    await consumed;
    const updates = streamEvents(received);
    const images = updates.filter((update) => update.kind === "image");
    const complete = updates.flatMap((update) =>
      update.kind === "event" && update.data.phase === "completed"
        ? [update.data]
        : [],
    );
    expect(images).toHaveLength(1);
    const tool = complete.find((event) => event.source === "tool");
    const capture = complete.find(
      (event) => event.source === "vm" && event.type === "screenshot",
    );
    expect(tool).toMatchObject({
      sessionId: context.sessionId,
      runId: context.runId,
      toolCallId: "call-1",
      payload: { imageId: images[0].data.id },
    });
    expect(capture).toMatchObject({
      parentEventId: tool?.id,
      payload: { imageId: images[0].data.id },
    });
    expect(complete).toHaveLength(4);
    expect(JSON.stringify(complete)).not.toContain("AQID");
  });

  it("records invalid tool input as a failed attempt without a VM operation", async () => {
    model(toolParts("computer", { action: "invented_action" }));
    const updates = streamEvents(await (await POST(request())).text());
    expect(
      updates.some(
        (update) => update.kind === "event" && update.data.source === "vm",
      ),
    ).toBe(false);
    expect(updates).toContainEqual(
      expect.objectContaining({
        kind: "event",
        data: expect.objectContaining({
          type: "invalid_tool",
          toolCallId: "call-1",
          phase: "failed",
          duration: null,
        }),
      }),
    );
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it.each(["returned", "thrown"])(
    "preserves a %s nonzero command result in failed tool and VM events",
    async (mode) => {
      const result = {
        stdout: "partial output",
        stderr: "command failed",
        exitCode: 1,
      };
      if (mode === "returned") mocks.command.mockResolvedValue(result);
      else
        mocks.command.mockRejectedValue(
          Object.assign(new Error("private SDK details"), result),
        );
      model(toolParts("bash", { command: "false" }));
      const stream = await (await POST(request())).text();
      const failed = streamEvents(stream).flatMap((update) =>
        update.kind === "event" && update.data.phase === "failed"
          ? [update.data]
          : [],
      );
      expect(failed).toHaveLength(2);
      expect(
        failed.every(
          (event) =>
            event.type === "bash" &&
            event.payload.exitCode === 1 &&
            event.payload.stderr === result.stderr,
        ),
      ).toBe(true);
      expect(stream).not.toContain("private SDK details");
    },
  );
});

it.each([{ command: "   " }, { command: "echo hello", restart: true }])(
  "records application-rejected Bash arguments without execution timing: %j",
  async (input) => {
    model(toolParts("bash", input));
    const stream = await (await POST(request())).text();
    const events = streamEvents(stream).flatMap((update) =>
      update.kind === "event" ? [update.data] : [],
    );
    expect(events.map((event) => event.phase)).toEqual(["initiated", "failed"]);
    expect(events[1]).toMatchObject({
      type: "bash",
      startedAt: null,
      endedAt: null,
      duration: null,
      error: { code: "invalid_input" },
    });
    expect(stream).toContain("No desktop action was executed");
    expect(mocks.connect).not.toHaveBeenCalled();
  },
);

it("retains the cursor result in both the parent tool and VM records", async () => {
  mocks.connect.mockResolvedValue({
    isRunning: async () => true,
    getCursorPosition: async () => ({ x: 42, y: 70 }),
  });
  model(toolParts("computer", { action: "cursor_position" }), textParts);
  const events = streamEvents(await (await POST(request())).text()).flatMap(
    (update) =>
      update.kind === "event" &&
      update.data.type === "pointer" &&
      update.data.phase === "completed"
        ? [update.data]
        : [],
  );
  expect(events).toHaveLength(2);
  expect(
    events.every(
      (event) =>
        event.type === "pointer" &&
        event.payload.coordinate?.join() === "42,70",
    ),
  ).toBe(true);
});
