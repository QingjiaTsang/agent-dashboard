import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { UIMessageChunk } from "ai";
import { eventContextSchema } from "../../lib/events/schema";
import { eventFixture } from "../event-fixtures";

async function simulateDesktop(page: Page) {
  let creations = 0;
  let viewerLoads = 0;
  let tasks = 0;
  // Existing demo artwork exercises full-size captures without a live screenshot request.
  const png = (await readFile("app/opengraph-image.png")).toString("base64");
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.hostname === "127.0.0.1" && !url.pathname.startsWith("/api/")
      ? route.continue()
      : route.abort();
  });
  await page.route("**/api/desktop", (route) => {
    creations++;
    return route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          kind: "desktop",
          data: {
            id: "responsive-desktop",
            token: "test-token",
            expiresAt: Date.now() + 300000,
            streamUrl: "https://responsive.e2b.app",
          },
        }) + "\n",
    });
  });
  await page.route("https://responsive.e2b.app/**", (route) => {
    viewerLoads++;
    return route.fulfill({
      contentType: "text/html",
      body: "<body style='background:#18181b;color:#fafafa;font:16px system-ui;padding:24px'><h1>Simulated desktop</h1><p>No model or E2B request is made.</p><input aria-label='Desktop note' placeholder='Viewer continuity check'></body>",
    });
  });
  await page.route("**/api/kill-desktop", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body: JSON.stringify({ kind: "ended", data: { stopped: true } }) + "\n",
    }),
  );
  await page.route("**/api/chat", async (route) => {
    tasks++;
    const context = eventContextSchema.parse(
      route.request().postDataJSON().context,
    );
    const event = eventFixture(context, {
      type: "bash",
      payload: {
        command: `printf '${"long-command-".repeat(30)}'`,
        stdout: "Fixture output\n".repeat(30),
        stderr: "",
        exitCode: 0,
      },
    });
    if (event.type !== "bash") throw new Error("Expected a Bash fixture.");
    const capture = eventFixture(context, {
      id: "capture-event",
      toolCallId: "call-2",
      sequence: [context.sequence, 1],
      payload: { imageId: "responsive-capture" },
    });
    const chunks: UIMessageChunk[] = [
      {
        type: "start",
        messageId: "responsive-answer",
        messageMetadata: { sessionId: context.sessionId, runId: context.runId },
      },
      {
        type: "tool-input-available",
        toolName: "bash",
        toolCallId: "call-1",
        input: { command: event.payload.command },
      },
      { type: "data-event", transient: true, data: event },
      {
        type: "tool-output-available",
        toolCallId: "call-1",
        output: { stdout: event.payload.stdout, stderr: "", exitCode: 0 },
      },
      {
        type: "tool-input-available",
        toolName: "computer",
        toolCallId: "call-2",
        input: { action: "screenshot" },
      },
      {
        type: "data-image",
        transient: true,
        data: {
          ...context,
          id: "responsive-capture",
          mediaType: "image/png",
          data: png,
        },
      },
      { type: "data-event", transient: true, data: capture },
      {
        type: "tool-output-available",
        toolCallId: "call-2",
        output: { type: "image", imageId: "responsive-capture", data: png },
      },
      { type: "text-start", id: "result" },
      {
        type: "text-delta",
        id: "result",
        delta: "The simulated task completed. " + "unbroken-result-".repeat(50),
      },
      { type: "text-end", id: "result" },
      { type: "finish", finishReason: "stop" },
    ];
    return route.fulfill({
      contentType: "text/event-stream",
      headers: { "x-vercel-ai-ui-message-stream": "v1" },
      body:
        chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("") +
        "data: [DONE]\n\n",
    });
  });
  return { counts: () => ({ creations, viewerLoads, tasks }) };
}

async function fitsViewport(page: Page) {
  expect(
    await page.evaluate(() => ({
      horizontal: document.documentElement.scrollWidth > innerWidth,
      vertical: document.documentElement.scrollHeight > innerHeight,
    })),
  ).toEqual({ horizontal: false, vertical: false });
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
]) {
  test(`responsive views stay usable at ${viewport.width}×${viewport.height}`, async ({
    page,
  }, info) => {
    await page.setViewportSize(viewport);
    await simulateDesktop(page);
    await page.goto("/");
    const compact = viewport.width < 768 || viewport.height < 500;
    const views = page.getByRole("group", { name: "Workspace views" });
    await expect(views).toBeVisible({ visible: compact });
    const send = page.getByRole("button", { name: "Send task" });
    await expect(send).toBeInViewport();
    await page
      .getByRole("textbox", { name: "Task" })
      .fill("Responsive layout check");
    await send.click();
    await expect(
      page.getByLabel("Bash: Complete", { exact: true }),
    ).toBeVisible();
    await fitsViewport(page);
    await page.screenshot({ path: info.outputPath("chat.png") });
    await page.getByRole("button", { name: "Inspect Bash event" }).click();
    await expect(
      page.getByRole("heading", { name: "bash details" }),
    ).toBeVisible();
    if (compact)
      await expect(
        page.getByRole("heading", { name: "bash details" }),
      ).toBeFocused();
    await fitsViewport(page);
    await page.screenshot({ path: info.outputPath("details.png") });
    if (compact)
      await views.getByRole("button", { name: "Desktop", exact: true }).click();
    await expect(page.getByTitle("Remote desktop")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "End desktop" }),
    ).toBeInViewport();
    await fitsViewport(page);
    await page.screenshot({ path: info.outputPath("desktop.png") });
    if (compact)
      await views.getByRole("button", { name: "Chat", exact: true }).click();
    await page
      .getByRole("button", { name: "Inspect screenshot event" })
      .click();
    await expect(
      page.getByAltText("Selected historical screenshot"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Download full-resolution capture" }),
    ).toBeVisible();
    await fitsViewport(page);
    await page.screenshot({ path: info.outputPath("capture.png") });
  });
}

test("preserves the iframe and draft through mobile views, rotation, and modal navigation", async ({
  page,
}, info) => {
  const fixture = await simulateDesktop(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const views = page.getByRole("group", { name: "Workspace views" });
  await page
    .getByRole("textbox", { name: "Task" })
    .fill("An independent draft");
  await views.getByRole("button", { name: "Desktop", exact: true }).click();
  await page.getByRole("button", { name: "Start desktop" }).click();
  const frame = page.frameLocator('iframe[title="Remote desktop"]');
  await frame
    .getByRole("textbox", { name: "Desktop note" })
    .fill("Same viewer");
  const original = await page.getByTitle("Remote desktop").elementHandle();
  for (const name of ["Details", "Chat", "Desktop"]) {
    await views.getByRole("button", { name, exact: true }).click();
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await frame.getByRole("textbox", { name: "Desktop note" }).click();
  await expect(
    frame.getByRole("textbox", { name: "Desktop note" }),
  ).toHaveValue("Same viewer");
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(
    page.getByRole("separator", { name: "Resize chat and desktop" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 480 });
  await views.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Task" })).toHaveValue(
    "An independent draft",
  );
  await expect(
    page.getByRole("button", { name: "Send task" }),
  ).toBeInViewport();
  await page.getByText("Debug · 0 events", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Send task" }),
  ).toBeInViewport();
  await fitsViewport(page);
  await page.screenshot({ path: info.outputPath("short-viewport.png") });
  await page.getByRole("button", { name: "Sessions", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Session navigation" });
  await expect(dialog).toBeVisible();
  await expect(
    page.getByRole("button", { name: "New session", exact: true }),
  ).toBeFocused();
  expect(
    await dialog.evaluate((element) => {
      document.querySelector<HTMLTextAreaElement>("textarea")?.focus();
      return element.contains(document.activeElement);
    }),
  ).toBe(true);
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "New session", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sessions", exact: true }),
  ).toBeFocused();
  expect(await original?.evaluate((element) => element.isConnected)).toBe(true);
  expect(fixture.counts()).toEqual({ creations: 1, viewerLoads: 1, tasks: 0 });
  await views.getByRole("button", { name: "Details", exact: true }).click();
  await page.getByRole("button", { name: "Sessions", exact: true }).click();
  await page.getByRole("button", { name: "New session", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Task" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Task" })).toHaveValue("");
  await page.getByRole("button", { name: "Sessions", exact: true }).click();
  await page
    .getByRole("button", { name: "Open session New session", exact: true })
    .last()
    .click();
  await expect(page.getByRole("textbox", { name: "Task" })).toHaveValue(
    "An independent draft",
  );
  expect(fixture.counts().creations).toBe(1);
});

test.describe("touch input", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test("keeps Enter as a newline and offers a visible send control", async ({
    page,
  }) => {
    const fixture = await simulateDesktop(page);
    await page.goto("/");
    const input = page.getByRole("textbox", { name: "Task" });
    await input.fill("First line");
    await input.press("Enter");
    await expect(input).toHaveValue("First line\n");
    await expect(page.getByText("Write a task, then tap send")).toBeVisible();
    const send = await page
      .getByRole("button", { name: "Send task" })
      .boundingBox();
    expect(send?.width).toBeGreaterThanOrEqual(44);
    expect(send?.height).toBeGreaterThanOrEqual(44);
    expect(fixture.counts()).toEqual({
      creations: 0,
      viewerLoads: 0,
      tasks: 0,
    });
  });
});
