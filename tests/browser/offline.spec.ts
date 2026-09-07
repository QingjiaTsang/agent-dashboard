import { expect, test } from "@playwright/test";
import type { UIMessageChunk } from "ai";

test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.hostname === "127.0.0.1" ? route.continue() : route.abort();
  });
});

test("opens without cloud work and recovers from disabled service requests", async ({
  page,
}) => {
  const apiRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/"))
      apiRequests.push(request.url());
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("textbox", { name: "Task" }).fill("Take a screenshot");
  await expect(page.getByRole("button", { name: "Send task" })).toBeEnabled();
  expect(apiRequests).toHaveLength(0);
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Send task" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Live services are not enabled" }),
  ).toHaveText("Live services are not enabled for this environment.");
  await expect(page.getByRole("textbox", { name: "Task" })).toHaveValue(
    "Take a screenshot",
  );
  await expect(page.getByRole("button", { name: "Send task" })).toBeEnabled();
  await page.getByRole("button", { name: "Start desktop" }).click();
  await expect.poll(() => apiRequests.length).toBe(2);
  await expect(
    page.getByRole("button", { name: "Start desktop" }),
  ).toBeEnabled();
  expect(apiRequests.every((url) => url.endsWith("/api/desktop"))).toBe(true);
  expect(pageErrors).toEqual([]);
});

test("renders a simulated stream and failed tool with usable recovery controls", async ({
  page,
}, testInfo) => {
  await page.route("**/api/kill-desktop", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body: JSON.stringify({ kind: "ended", data: { stopped: true } }) + "\n",
    }),
  );
  await page.route("**/api/desktop", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          kind: "desktop",
          data: {
            id: "test-desktop",
            token: "test-token",
            expiresAt: Date.now() + 300_000,
            streamUrl: "https://desktop.e2b.app",
          },
        }) + "\n",
    }),
  );
  await page.route("https://desktop.e2b.app/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<p>Simulated desktop. No E2B connection.</p>",
    }),
  );
  const chunks: UIMessageChunk[] = [
    { type: "start", messageId: "test-assistant" },
    { type: "text-start", id: "text-1" },
    { type: "text-delta", id: "text-1", delta: "Checking the desktop." },
    { type: "text-end", id: "text-1" },
    {
      type: "tool-input-available",
      toolName: "computer",
      toolCallId: "call-1",
      input: { action: "screenshot" },
    },
    {
      type: "tool-output-error",
      toolCallId: "call-1",
      errorText: "Screenshot failed. Please retry.",
    },
    { type: "finish", finishReason: "stop" },
  ];
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      contentType: "text/event-stream",
      headers: { "x-vercel-ai-ui-message-stream": "v1" },
      body:
        chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") +
        "data: [DONE]\n\n",
    }),
  );
  await page.goto("/");
  await page.getByRole("textbox", { name: "Task" }).fill("Take a screenshot");
  await page.getByRole("button", { name: "Send task" }).click();
  await expect(page.getByText("Checking the desktop.")).toBeVisible();
  await expect(page.getByLabel("screenshot: Failed")).toBeVisible();
  await expect(page.getByTitle("Remote desktop")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Start desktop" }),
  ).toBeEnabled();
  await page.getByRole("textbox", { name: "Task" }).fill("Try again");
  await expect(page.getByRole("button", { name: "Send task" })).toBeEnabled();
  await page.screenshot({
    path: testInfo.outputPath("offline-recovery.png"),
    fullPage: true,
  });
});

test("uses shared event records for tool cards, counters, and selected debug details", async ({
  page,
}, testInfo) => {
  await page.route("**/api/desktop", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          kind: "desktop",
          data: {
            id: "desktop-1",
            token: "test-token",
            expiresAt: Date.now() + 300_000,
            streamUrl: "https://desktop.e2b.app",
          },
        }) + "\n",
    }),
  );
  await page.route("https://desktop.e2b.app/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<p>Simulated desktop. No E2B connection.</p>",
    }),
  );
  await page.route("**/api/chat", async (route) => {
    const { eventContextSchema } = await import("../../lib/events/schema");
    const { eventFixture } = await import("../event-fixtures");
    const scope = eventContextSchema.parse(
      route.request().postDataJSON().context,
    );
    const tool = eventFixture(scope, { payload: { imageId: "image-1" } });
    const child = eventFixture(scope, {
      id: "vm-1",
      source: "vm",
      parentEventId: tool.id,
      sequence: [scope.sequence, 1],
      payload: { imageId: "image-1" },
    });
    const png =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lN8AAAAASUVORK5CYII=";
    const chunks: UIMessageChunk[] = [
      {
        type: "start",
        messageId: "assistant-events",
        messageMetadata: { sessionId: scope.sessionId, runId: scope.runId },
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
          id: "image-1",
          sessionId: scope.sessionId,
          runId: scope.runId,
          operationId: scope.operationId,
          mediaType: "image/png",
          data: png,
        },
      },
      { type: "data-event", transient: true, data: child },
      { type: "data-event", transient: true, data: tool },
      { type: "data-event", transient: true, data: tool },
      {
        type: "tool-output-available",
        toolCallId: "call-1",
        output: { type: "image", imageId: "image-1", data: png },
      },
      { type: "text-start", id: "result-1" },
      { type: "text-delta", id: "result-1", delta: "Screenshot captured." },
      { type: "text-end", id: "result-1" },
      { type: "finish", finishReason: "stop" },
    ];
    await route.fulfill({
      contentType: "text/event-stream",
      headers: { "x-vercel-ai-ui-message-stream": "v1" },
      body:
        chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") +
        "data: [DONE]\n\n",
    });
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "Task" }).fill("Take a screenshot");
  await page.getByRole("button", { name: "Send task" }).click();
  const card = page.getByLabel("screenshot: Complete", { exact: true });
  await expect(card).toContainText("8 ms");
  await expect(page.getByText("Agent: idle", { exact: true })).toBeVisible();
  await page.getByText("Debug · 2 events", { exact: true }).click();
  await expect(
    page.getByText("Tool attempts: screenshot: 1", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("VM operations: screenshot: 1", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Inspect screenshot event" }).click();
  await expect(page.getByLabel("Selected event data")).toContainText(
    '"id": "event-1"',
  );
  await expect(page.getByLabel("Selected event data")).toContainText(
    '"duration": 8',
  );
  await expect(page.getByTitle("Remote desktop")).toHaveCount(1);
  await page.screenshot({
    path: testInfo.outputPath("offline-events.png"),
    fullPage: true,
  });
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
]) {
  test(`keeps the split usable and keyboard/pointer resizable at ${viewport.width}×${viewport.height}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const chat = page.getByRole("region", { name: "Chat", exact: true });
    const desktop = page.getByRole("region", {
      name: "Desktop and tool details",
    });
    const splitter = page.getByRole("separator", {
      name: "Resize chat and desktop",
    });
    const left = await chat.boundingBox();
    const right = await desktop.boundingBox();
    expect(left && right && left.x < right.x).toBe(true);
    await expect(page.getByRole("textbox", { name: "Task" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Start desktop" }),
    ).toBeVisible();
    await splitter.focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(async () => (await chat.boundingBox())?.width)
      .toBeGreaterThan(left?.width ?? 0);
    const beforeDrag = await chat.boundingBox();
    const handle = await splitter.boundingBox();
    if (!handle) throw new Error("The splitter has no pointer target.");
    await page.mouse.move(
      handle.x + handle.width / 2,
      handle.y + handle.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(handle.x - 45, handle.y + handle.height / 2, {
      steps: 8,
    });
    await page.mouse.up();
    await expect
      .poll(async () => (await chat.boundingBox())?.width)
      .toBeLessThan(beforeDrag?.width ?? 0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("dashboard-layout.png"),
      fullPage: true,
    });
  });
}
