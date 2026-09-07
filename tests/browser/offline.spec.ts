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
    route.fulfill({ json: { stopped: true } }),
  );
  await page.route("**/api/desktop", (route) =>
    route.fulfill({
      json: {
        id: "test-desktop",
        token: "test-token",
        streamUrl: "https://desktop.e2b.app",
      },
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
