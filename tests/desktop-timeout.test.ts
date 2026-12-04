// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createStore } from "jotai";
import { SessionDesktop } from "@/lib/sessions/desktop";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, "timeout").mockImplementation((milliseconds) => {
    const controller = new AbortController();
    setTimeout(
      () => controller.abort(new DOMException("Timed out", "TimeoutError")),
      milliseconds,
    );
    return controller.signal;
  });
});
afterEach(() => vi.useRealTimers());

function delayedDesktop(delay: number) {
  const store = createStore();
  const desktop = new SessionDesktop(
    store,
    "timeout-session",
    vi.fn(),
    vi.fn(),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockImplementation((_url, init) =>
      Promise.resolve(
        new Response(
          new ReadableStream({
            start(controller) {
              const timer = setTimeout(() => {
                controller.enqueue(
                  new TextEncoder().encode(
                    JSON.stringify({
                      kind: "desktop",
                      data: {
                        id: "slow-desktop",
                        token: "test-lease",
                        streamUrl: "https://slow.e2b.app",
                        expiresAt: Date.now() + 300000,
                      },
                    }) + "\n",
                  ),
                );
                controller.close();
              }, delay);
              init?.signal?.addEventListener(
                "abort",
                () => {
                  clearTimeout(timer);
                  controller.error(
                    new DOMException(
                      "BodyStreamBuffer was aborted",
                      "AbortError",
                    ),
                  );
                },
                { once: true },
              );
            },
          }),
          { headers: { "Content-Type": "application/x-ndjson" } },
        ),
      ),
    ),
  );
  return { store, desktop };
}

it("allows a cold desktop and stream to finish after 55 seconds", async () => {
  const { store, desktop } = delayedDesktop(55_000);
  const result = desktop.prepare().then(
    () => "ready",
    () => "failed",
  );
  await vi.advanceTimersByTimeAsync(55_000);
  expect(await result).toBe("ready");
  expect(store.get(desktop.state).phase).toBe("ready");
});

it("explains a genuine preparation timeout and releases the pending attempt", async () => {
  const { store, desktop } = delayedDesktop(180_000);
  const result = desktop.prepare().then(
    () => null,
    (error) => (error instanceof Error ? error.message : "Unknown error"),
  );
  await vi.advanceTimersByTimeAsync(90_001);
  expect(await result).toContain("timed out");
  expect(store.get(desktop.state).phase).toBe("error");
  expect(store.get(desktop.state).error).not.toContain("BodyStreamBuffer");
  void desktop.prepare().catch(() => undefined);
  expect(fetch).toHaveBeenCalledTimes(2);
});
