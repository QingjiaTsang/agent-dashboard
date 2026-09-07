import { describe, expect, it } from "vitest";
import { readOperationResponse } from "@/lib/desktop";
import { context, eventFixture } from "./event-fixtures";
import type { EventUpdate } from "@/lib/events/schema";

describe("desktop event stream boundary", () => {
  it("decodes split UTF-8 frames in order and returns the final desktop connection", async () => {
    const event = eventFixture(
      { ...context, runId: null },
      {
        source: "vm",
        type: "type",
        payload: { text: "迪拜" },
        toolCallId: null,
      },
    );
    const connection = {
      id: "desktop-1",
      token: "test-token",
      expiresAt: Date.now() + 300_000,
      streamUrl: "https://desktop.e2b.app",
    };
    const bytes = new TextEncoder().encode(
      JSON.stringify({ kind: "event", data: event }) +
        "\n" +
        JSON.stringify({ kind: "desktop", data: connection }),
    );
    const response = new Response(
      new ReadableStream({
        start(controller) {
          for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
          controller.close();
        },
      }),
    );
    const updates: EventUpdate[] = [];
    expect(
      await readOperationResponse(response, (update) => updates.push(update)),
    ).toEqual({ kind: "desktop", data: connection });
    expect(updates).toEqual([{ kind: "event", data: event }]);
  });
  it.each([
    "{invalid}\n",
    JSON.stringify({ kind: "event", data: {} }) + "\n",
    "",
  ])("rejects malformed or incomplete streams: %s", async (body) => {
    await expect(
      readOperationResponse(new Response(body), () => undefined),
    ).rejects.toThrow();
  });
});
