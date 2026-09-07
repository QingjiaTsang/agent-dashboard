import { expect, test, type Page } from "@playwright/test";
import type { UIMessageChunk } from "ai";
import { eventContextSchema } from "../../lib/events/schema";
import { eventFixture } from "../event-fixtures";

const historyKey = "agent-workspace.history.v1";
async function simulateWorkspace(page: Page, holdFirst = false) {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let desktops = 0;
  let tasks = 0;
  await page.route("**/api/desktop", (route) => {
    const id = `simulated-${++desktops}`;
    return route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          kind: "desktop",
          data: {
            id,
            token: `test-lease-${id}`,
            streamUrl: `https://${id}.e2b.app`,
            expiresAt: Date.now() + 300000,
          },
        }) + "\n",
    });
  });
  await page.route("https://*.e2b.app/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<body style='background:#18181b;color:#d4d4d8;font:14px system-ui;padding:30px'><p>Simulated desktop</p><p>No live E2B connection.</p></body>",
    }),
  );
  await page.route("**/api/kill-desktop", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body: JSON.stringify({ kind: "ended", data: { stopped: true } }) + "\n",
    }),
  );
  await page.route("**/api/chat", async (route) => {
    const n = ++tasks;
    const context = eventContextSchema.parse(
      route.request().postDataJSON().context,
    );
    if (holdFirst && n === 1) await gate;
    const imageId = `capture-${n}`;
    const png =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lN8AAAAASUVORK5CYII=";
    const event = eventFixture(context, {
      id: `event-${n}`,
      payload: { imageId },
      timestamp: Date.now(),
      startedAt: Date.now(),
      endedAt: Date.now() + 8,
    });
    const chunks: UIMessageChunk[] = [
      {
        type: "start",
        messageId: `answer-${n}`,
        messageMetadata: { sessionId: context.sessionId, runId: context.runId },
      },
      {
        type: "tool-input-available",
        toolName: "computer",
        toolCallId: "call-1",
        input: { action: "screenshot" },
      },
      {
        type: "data-image",
        transient: true,
        data: {
          id: imageId,
          sessionId: context.sessionId,
          runId: context.runId,
          operationId: context.operationId,
          mediaType: "image/png",
          data: png,
        },
      },
      { type: "data-event", transient: true, data: event },
      {
        type: "tool-output-available",
        toolCallId: "call-1",
        output: { type: "image", imageId, data: png },
      },
      { type: "text-start", id: "result" },
      { type: "text-delta", id: "result", delta: `Completed task ${n}` },
      { type: "text-end", id: "result" },
      { type: "finish", finishReason: "stop" },
    ];
    await route
      .fulfill({
        contentType: "text/event-stream",
        headers: { "x-vercel-ai-ui-message-stream": "v1" },
        body:
          chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") +
          "data: [DONE]\n\n",
      })
      .catch(() => undefined);
  });
  return { release, desktopCount: () => desktops };
}
async function sessions(page: Page) {
  await page.getByRole("button", { name: "Sessions", exact: true }).click();
}

test("keeps a background task isolated, shows its unread result, and restores both histories and captures", async ({
  page,
}, testInfo) => {
  const fixture = await simulateWorkspace(page, true);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("textbox", { name: "Task" }).fill("Dubai weather");
  const request = page.waitForRequest("**/api/chat");
  await page.getByRole("button", { name: "Send task" }).click();
  await request;
  await sessions(page);
  await expect(page.getByLabel("Task running")).toBeVisible();
  await page.getByRole("button", { name: "New session" }).click();
  await page.getByRole("textbox", { name: "Task" }).fill("Flight draft");
  await expect(page.getByRole("button", { name: "Send task" })).toBeDisabled();
  await expect(
    page.getByText("Another session is running.", { exact: false }),
  ).toBeVisible();
  expect(fixture.desktopCount()).toBe(1);
  fixture.release();
  await expect(page.getByRole("button", { name: "Send task" })).toBeEnabled();
  await expect(page.getByText("Completed task 1")).toHaveCount(0);
  await sessions(page);
  await expect(page.getByLabel("New result", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Open session Dubai weather" })
    .click();
  await expect(page.getByText("Completed task 1")).toBeVisible();
  const frame = await page.getByTitle("Remote desktop").elementHandle();
  await page.getByRole("button", { name: "Inspect screenshot event" }).click();
  await expect(
    page.getByAltText("Selected historical screenshot"),
  ).toBeVisible();
  expect(await frame?.evaluate((element) => element.isConnected)).toBe(true);
  await sessions(page);
  await expect(page.getByLabel("New result", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Open session New session" }).click();
  await expect(page.getByRole("textbox", { name: "Task" })).toHaveValue(
    "Flight draft",
  );
  await page.getByRole("button", { name: "Send task" }).click();
  await expect(page.getByText("Completed task 2")).toBeVisible();
  expect(fixture.desktopCount()).toBe(2);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), historyKey))
    .toContain("Completed task 2");
  expect(
    await page.evaluate((key) => localStorage.getItem(key), historyKey),
  ).not.toContain("test-lease");
  await page.reload();
  await expect(page.getByText("Completed task 2")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await sessions(page);
  await page
    .getByRole("button", { name: "Open session Dubai weather" })
    .click();
  await expect(page.getByText("Completed task 1")).toBeVisible();
  await page.getByRole("button", { name: "Inspect screenshot event" }).click();
  await expect(
    page.getByAltText("Selected historical screenshot"),
  ).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(fixture.desktopCount()).toBe(2);
  expect(errors).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath("restored-capture-history.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(
    page.getByAltText("Selected historical screenshot"),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("tablet-restored-history.png"),
    fullPage: true,
  });
  await sessions(page);
  await expect(
    page.getByRole("button", { name: "Open session Flight draft" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Delete session Dubai weather" }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("tablet-session-navigation.png"),
    fullPage: true,
  });
});

test("reload interrupts a pending task and does not recreate a desktop or resume the model", async ({
  page,
}) => {
  const fixture = await simulateWorkspace(page, true);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Task" }).fill("Unfinished task");
  const started = page.waitForRequest("**/api/chat");
  await page.getByRole("button", { name: "Send task" }).click();
  await started;
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), historyKey))
    .toContain("Unfinished task");
  await page.reload();
  fixture.release();
  await expect(
    page.getByText(
      "This task was interrupted by a page reload. It will not resume automatically.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Send task" })).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(fixture.desktopCount()).toBe(1);
});

test("does not overwrite corrupt history until the recovery choice is confirmed", async ({
  page,
}) => {
  await simulateWorkspace(page);
  await page.addInitScript(
    (key) => localStorage.setItem(key, "{broken-history"),
    historyKey,
  );
  await page.goto("/");
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: /Saved history could not|Changes are not saved/ }),
  ).toContainText("original saved data has been left untouched");
  await page
    .getByRole("textbox", { name: "Task" })
    .fill("Keep working in memory");
  expect(
    await page.evaluate((key) => localStorage.getItem(key), historyKey),
  ).toBe("{broken-history");
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Replace unreadable history" })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: /Saved history could not|Changes are not saved/ }),
  ).toHaveCount(0);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), historyKey),
  ).toContain("Keep working in memory");
});

test("makes failed deletion persistence explicit and retains the deletion after retry and reload", async ({
  page,
}) => {
  await simulateWorkspace(page);
  await page.goto("/");
  const before = await page.evaluate(
    (key) => localStorage.getItem(key),
    historyKey,
  );
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    window.addEventListener(
      "restore-test-storage",
      () => {
        Storage.prototype.setItem = original;
      },
      { once: true },
    );
    Storage.prototype.setItem = function () {
      throw new DOMException("Test quota exceeded", "QuotaExceededError");
    };
  });
  await page.getByRole("textbox", { name: "Task" }).fill("Unsaved draft");
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: /Saved history could not|Changes are not saved/ }),
  ).toContainText("Changes are not saved");
  await sessions(page);
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Delete session New session" })
    .click();
  await page.getByRole("button", { name: "Close sessions" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: /Saved history could not|Changes are not saved/ }),
  ).toContainText("deletion has not been saved");
  expect(
    await page.evaluate((key) => localStorage.getItem(key), historyKey),
  ).toBe(before);
  await page.evaluate(() =>
    window.dispatchEvent(new Event("restore-test-storage")),
  );
  await page.getByRole("button", { name: "Retry saving" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: /Saved history could not|Changes are not saved/ }),
  ).toHaveCount(0);
  const after = await page.evaluate(
    (key) => localStorage.getItem(key),
    historyKey,
  );
  expect(after).not.toBe(before);
  expect(after).not.toContain("Unsaved draft");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Task" })).toHaveValue("");
});
