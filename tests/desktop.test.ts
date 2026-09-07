import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as prepare } from "@/app/api/desktop/route";
import { POST as stop } from "@/app/api/kill-desktop/route";
import { getDesktop } from "@/lib/e2b/utils";
import {
  createDesktopToken,
  readDesktopToken,
} from "@/lib/server/desktop-token";

const mock = vi.hoisted(() => ({
  create: vi.fn(),
  connect: vi.fn(),
  kill: vi.fn(),
}));
vi.mock("@e2b/desktop", () => ({ Sandbox: mock }));
beforeEach(() => {
  mock.create.mockReset();
  mock.connect.mockReset();
  mock.kill.mockReset();
});
const request = (body: unknown) =>
  new Request("http://localhost/api/desktop", {
    method: "POST",
    body: JSON.stringify(body),
  });

describe("desktop lifecycle", () => {
  it("blocks all creation and cleanup without opt-in", async () => {
    expect((await prepare(request({}))).status).toBe(503);
    expect((await stop(request({ token: "arbitrary-id" }))).status).toBe(503);
    expect(mock.create).not.toHaveBeenCalled();
    expect(mock.kill).not.toHaveBeenCalled();
  });
  it("validates model configuration before creating a desktop for a task", async () => {
    vi.stubEnv("AI_SERVICES_ENABLED", "true");
    vi.stubEnv("ANTHROPIC_BASE_URL", "");
    expect((await prepare(request({ intent: "task" }))).status).toBe(503);
    expect(mock.create).not.toHaveBeenCalled();
  });
  it("cleans up a failed stream startup and can create on explicit retry", async () => {
    vi.stubEnv("AI_SERVICES_ENABLED", "true");
    const kill = vi.fn().mockResolvedValue(true);
    const start = vi
      .fn()
      .mockRejectedValueOnce(new Error("private service detail"))
      .mockResolvedValueOnce(undefined);
    mock.create.mockResolvedValue({
      sandboxId: "desktop-1",
      stream: { start, getUrl: () => "https://desktop.e2b.app" },
      kill,
    });
    const failed = await prepare(request({}));
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain("private service detail");
    expect(kill).toHaveBeenCalledTimes(1);
    const retried = await prepare(request({}));
    expect(retried.status).toBe(200);
    expect(await retried.json()).toMatchObject({
      id: "desktop-1",
      streamUrl: "https://desktop.e2b.app",
    });
  });
  it("rejects tampered desktop identities before reaching E2B", async () => {
    vi.stubEnv("AI_SERVICES_ENABLED", "true");
    const token = createDesktopToken("desktop-1").replace(
      "desktop-1",
      "desktop-2",
    );
    expect((await stop(request({ token }))).status).toBe(410);
    expect(mock.kill).not.toHaveBeenCalled();
  });
  it("cleanup never creates or reconnects a missing desktop", async () => {
    vi.stubEnv("AI_SERVICES_ENABLED", "true");
    mock.kill.mockResolvedValue(false);
    expect(
      (await stop(request({ token: createDesktopToken("desktop-1") }))).status,
    ).toBe(200);
    expect(mock.kill).toHaveBeenCalledWith("desktop-1", {
      apiKey: "test-desktop-key",
    });
    expect(mock.create).not.toHaveBeenCalled();
    expect(mock.connect).not.toHaveBeenCalled();
  });
  it("expires a desktop token without extending its lifetime on reconnect", () => {
    const token = createDesktopToken("desktop-1");
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 300_001);
    expect(() => readDesktopToken(token)).toThrow("expired");
  });
  it("connects using only the remaining lease and still permits signed cleanup after expiry", async () => {
    vi.stubEnv("AI_SERVICES_ENABLED", "true");
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now);
    const token = createDesktopToken("desktop-1");
    vi.spyOn(Date, "now").mockReturnValue(now + 240_000);
    mock.connect.mockResolvedValue({ isRunning: async () => true });
    await getDesktop(readDesktopToken(token));
    expect(mock.connect).toHaveBeenCalledWith("desktop-1", {
      apiKey: "test-desktop-key",
      timeoutMs: 60_000,
    });
    vi.spyOn(Date, "now").mockReturnValue(now + 300_001);
    expect(() => readDesktopToken(token)).toThrow("expired");
    expect((await stop(request({ token }))).status).toBe(200);
    expect(mock.kill).toHaveBeenCalledTimes(1);
  });
});
