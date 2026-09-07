import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { simulateReadableStream } from "ai";
import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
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
const finish = (unified: "stop" | "tool-calls"): LanguageModelV4StreamPart => ({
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
    body: JSON.stringify({ token: createDesktopToken("desktop-1"), messages }),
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
