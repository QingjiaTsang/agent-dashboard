import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as prepare } from "@/app/api/desktop/route";
import { POST as stop } from "@/app/api/kill-desktop/route";
import type { EventUpdate } from "@/lib/events/schema";
import { context } from "./event-fixtures";
import { readOperationResponse } from "@/lib/desktop";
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
const request = (body: Record<string, unknown>) =>
  new Request("http://localhost/api/desktop", {
    method: "POST",
    body: JSON.stringify({ context: { ...context, runId: null }, ...body }),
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
    expect(failed.status).toBe(200);
    const failedText = await failed.clone().text();
    expect(failedText).not.toContain("private service detail");
    await expect(
      readOperationResponse(failed, () => undefined),
    ).rejects.toThrow("operation failed");
    expect(kill).toHaveBeenCalledTimes(1);
    const retried = await prepare(request({}));
    expect(retried.status).toBe(200);
    expect(await readOperationResponse(retried, () => undefined)).toMatchObject(
      {
        kind: "desktop",
        data: {
          id: "desktop-1",
          expiresAt: expect.any(Number),
          streamUrl: "https://desktop.e2b.app",
        },
      },
    );
  });
  it("rejects tampered desktop identities before reaching E2B", async () => {
    vi.stubEnv("AI_SERVICES_ENABLED", "true");
    const token = createDesktopToken("desktop-1", context.sessionId).replace(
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
      (
        await stop(
          request({
            token: createDesktopToken("desktop-1", context.sessionId),
          }),
        )
      ).status,
    ).toBe(200);
    expect(mock.kill).toHaveBeenCalledWith("desktop-1", {
      apiKey: "test-desktop-key",
    });
    expect(mock.create).not.toHaveBeenCalled();
    expect(mock.connect).not.toHaveBeenCalled();
  });
  it("expires a desktop token without extending its lifetime on reconnect", () => {
    const token = createDesktopToken("desktop-1", context.sessionId);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 300_001);
    expect(() => readDesktopToken(token)).toThrow("expired");
  });
  it("connects using only the remaining lease and still permits signed cleanup after expiry", async () => {
    vi.stubEnv("AI_SERVICES_ENABLED", "true");
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now);
    const token = createDesktopToken("desktop-1", context.sessionId);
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

it("streams desktop creation and termination as distinct VM operations", async () => {
  vi.stubEnv("AI_SERVICES_ENABLED", "true");
  mock.create.mockResolvedValue({
    sandboxId: "desktop-1",
    stream: {
      start: async () => undefined,
      getUrl: () => "https://desktop.e2b.app",
    },
  });
  mock.kill.mockResolvedValue(true);
  const updates: EventUpdate[] = [];
  const result = await readOperationResponse(
    await prepare(request({})),
    (update) => updates.push(update),
  );
  if (result.kind !== "desktop") throw new Error("Expected a desktop");
  await readOperationResponse(
    await stop(
      request({
        token: result.data.token,
        context: {
          ...context,
          runId: null,
          operationId: "cleanup-1",
          sequence: 1,
        },
      }),
    ),
    (update) => updates.push(update),
  );
  const completed = updates.flatMap((update) =>
    update.kind === "event" && update.data.phase === "completed"
      ? [update.data]
      : [],
  );
  expect(
    completed.map((event) => event.type === "desktop" && event.payload.action),
  ).toEqual(["create", "start_stream", "terminate"]);
  expect(
    completed.every(
      (event) =>
        event.source === "vm" &&
        event.runId === null &&
        event.sandboxId === "desktop-1",
    ),
  ).toBe(true);
});

it("rejects a desktop token presented by another session", async () => {
  vi.stubEnv("AI_SERVICES_ENABLED", "true");
  expect(
    (
      await stop(
        request({ token: createDesktopToken("desktop-1", "other-session") }),
      )
    ).status,
  ).toBe(410);
  expect(mock.kill).not.toHaveBeenCalled();
});

it("restores the viewer address on reconnect without restarting the existing VNC server", async () => {
  vi.stubEnv("AI_SERVICES_ENABLED", "true");
  const getUrl = vi.fn(() => {
    throw new Error("Server is not running");
  });
  const start = vi.fn(() => {
    throw new Error("Stream is already running");
  });
  mock.connect.mockResolvedValue({
    sandboxId: "desktop-1",
    isRunning: async () => true,
    getHost: (port: number) => `${port}-desktop-1.e2b.app`,
    stream: { getUrl, start },
  });
  const token = createDesktopToken("desktop-1", context.sessionId);
  const result = await readOperationResponse(
    await prepare(request({ token })),
    () => undefined,
  );
  expect(result).toMatchObject({
    kind: "desktop",
    data: {
      id: "desktop-1",
      token,
      expiresAt: readDesktopToken(token).expiresAt,
      streamUrl:
        "https://6080-desktop-1.e2b.app/vnc.html?autoconnect=true&resize=scale",
    },
  });
  expect(getUrl).not.toHaveBeenCalled();
  expect(start).not.toHaveBeenCalled();
  expect(mock.create).not.toHaveBeenCalled();
});
