import { describe, expect, it, vi } from "vitest";
import { generateText } from "ai";
import { getModelConfig, requireLiveServices } from "@/lib/server/config";
import { getModel } from "@/lib/server/model";

const config = {
  ANTHROPIC_API_KEY: "test-key",
  ANTHROPIC_BASE_URL: "https://cf.api.fan/v1/",
  ANTHROPIC_MODEL: "claude-sonnet-4-6",
};

describe("server configuration", () => {
  it("requires explicit opt-in, even when keys are present", () => {
    expect(() => requireLiveServices(config)).toThrow("not enabled");
    expect(() =>
      requireLiveServices({ ...config, AI_SERVICES_ENABLED: "true" }),
    ).not.toThrow();
  });
  it.each(["ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "ANTHROPIC_MODEL"])(
    "reports missing %s without making a request",
    (name) => {
      expect(() => getModelConfig({ ...config, [name]: "" })).toThrow(name);
      expect(fetch).not.toHaveBeenCalled();
    },
  );
  it.each([
    "not-a-url",
    "http://cf.api.fan/v1",
    "https://cf.api.fan/v1/messages",
    "https://user:secret@cf.api.fan/v1",
    "https://cf.api.fan/v1?key=secret",
  ])("rejects unsafe or incorrect provider base %s", (value) => {
    expect(() =>
      getModelConfig({ ...config, ANTHROPIC_BASE_URL: value }),
    ).toThrow("ANTHROPIC_BASE_URL");
  });
  it("normalizes the configured base without substituting an official endpoint", () => {
    expect(getModelConfig(config).baseURL).toBe("https://cf.api.fan/v1");
  });
  it("uses the configured URL, token and model in the real provider serializer", async () => {
    const network = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "response-1",
          type: "message",
          role: "assistant",
          model: "claude-sonnet-4-6",
          content: [{ type: "text", text: "Configured" }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", network);
    expect(
      (await generateText({ model: getModel(), prompt: "Test", maxRetries: 0 }))
        .text,
    ).toBe("Configured");
    const [url, options] = network.mock.calls[0];
    expect(String(url)).toBe("https://provider.example/v1/messages");
    expect(new Headers(options?.headers).get("x-api-key")).toBe(
      "test-provider-key",
    );
    expect(JSON.parse(String(options?.body))).toMatchObject({
      model: "claude-sonnet-4-6",
    });
  });
});
