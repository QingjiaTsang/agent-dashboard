import { afterEach, beforeEach, vi } from "vitest";

beforeEach(() => {
  vi.stubEnv("AI_SERVICES_ENABLED", "false");
  vi.stubEnv("ANTHROPIC_API_KEY", "test-provider-key");
  vi.stubEnv("ANTHROPIC_BASE_URL", "https://provider.example/v1");
  vi.stubEnv("ANTHROPIC_MODEL", "claude-sonnet-4-6");
  vi.stubEnv("E2B_API_KEY", "test-desktop-key");
  vi.stubEnv("E2B_API_URL", "http://127.0.0.1:1");
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("Unexpected network request in an offline test.");
    }),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
