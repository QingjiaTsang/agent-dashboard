import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import type { ImageResource } from "../../lib/events/schema";
import type { SavedMessage } from "../../lib/sessions/messages";
import { eventFixture } from "../event-fixtures";

const historyKey = "agent-workspace.history.v1";

test("restores a screenshot-heavy workspace and recovers from the browser's actual storage quota", async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000);
  // An existing full-resolution demo image is a size fixture, not live model evidence.
  const png = (await readFile("app/opengraph-image.png")).toString("base64");
  const images: ImageResource[] = [];
  const events = [];
  const sessions = [];
  for (let session = 0; session < 4; session++) {
    const sessionId = `capacity-session-${session}`;
    const runId = `capacity-run-${session}`;
    const operationId = `capacity-operation-${session}`;
    const parts: SavedMessage["parts"] = [];
    for (let capture = 0; capture < 10; capture++) {
      const imageId = `capacity-image-${session}-${capture}`;
      const toolCallId = `capacity-call-${session}-${capture}`;
      images.push({
        id: imageId,
        sessionId,
        runId,
        operationId,
        mediaType: "image/png",
        data: png,
      });
      events.push(
        eventFixture(
          { sessionId, runId, operationId, sequence: session },
          {
            id: `capacity-event-${session}-${capture}`,
            toolCallId,
            sequence: [session, capture],
            payload: { imageId },
          },
        ),
      );
      parts.push({
        type: "tool-computer",
        toolCallId,
        state: "output-available",
        input: { action: "screenshot" },
        output: { type: "image", imageId },
      });
    }
    parts.push({ type: "text", text: `Capacity history ${session + 1}` });
    sessions.push({
      meta: {
        id: sessionId,
        title: `Capacity session ${session + 1}`,
        createdAt: 1000 + session,
        updatedAt: 2000 + session,
        phase: "completed",
        unseen: false,
        error: null,
        notice: null,
      },
      messages: [
        {
          id: `capacity-message-${session}`,
          role: "assistant",
          metadata: { sessionId, runId },
          parts,
        },
      ],
      draft: "",
    });
  }
  const seed = JSON.stringify({
    version: 1,
    selectedSessionId: "capacity-session-0",
    sessions,
    events,
    images,
  });
  expect(seed.length).toBeGreaterThan(2.5 * 1024 * 1024);
  const apiRequests: string[] = [];
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/"))
      apiRequests.push(request.url());
  });
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1"
      ? route.continue()
      : route.abort(),
  );
  await page.addInitScript(
    ({ key, value }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    },
    { key: historyKey, value: seed },
  );
  await page.goto("/");
  await expect(
    page.getByText("Capacity history 1", { exact: true }),
  ).toBeVisible();
  await expect(page.getByAltText("Desktop screenshot")).toHaveCount(10);
  await page
    .getByRole("button", { name: "Inspect screenshot event" })
    .last()
    .click();
  await expect(
    page.getByAltText("Selected historical screenshot"),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByAltText("Selected historical screenshot")
        .evaluate((image: HTMLImageElement) => [
          image.naturalWidth,
          image.naturalHeight,
        ]),
    )
    .toEqual([2400, 1256]);
  await page.getByRole("button", { name: "Sessions", exact: true }).click();
  await page
    .getByRole("button", { name: "Open session Capacity session 4" })
    .click();
  await expect(
    page.getByText("Capacity history 4", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Task" })
    .fill("Saved capacity draft");
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), historyKey))
    .toContain("Saved capacity draft");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Task" })).toHaveValue(
    "Saved capacity draft",
  );
  await expect(page.getByAltText("Desktop screenshot")).toHaveCount(10);
  await expect
    .poll(() =>
      page
        .getByAltText("Desktop screenshot")
        .evaluateAll((elements) =>
          elements.every(
            (image) =>
              image instanceof HTMLImageElement &&
              image.complete &&
              image.naturalWidth === 2400,
          ),
        ),
    )
    .toBe(true);
  await expect(
    page.getByText("History saved locally", { exact: true }),
  ).toBeVisible();
  const before = await page.evaluate(
    (key) => localStorage.getItem(key),
    historyKey,
  );
  if (before === null)
    throw new Error("The restored workspace was not persisted.");
  expect(before.split(png).length - 1).toBe(40);
  const quota = await page.evaluate(() => {
    let padding = "";
    let failures = 0;
    for (const size of [1024 * 1024, 64 * 1024, 4 * 1024, 256]) {
      const chunk = "q".repeat(size);
      while (padding.length < 12 * 1024 * 1024) {
        try {
          localStorage.setItem("capacity-test-padding", padding + chunk);
          padding += chunk;
        } catch (error) {
          if (
            !(error instanceof DOMException) ||
            error.name !== "QuotaExceededError"
          )
            throw error;
          failures++;
          break;
        }
      }
    }
    return { paddingCharacters: padding.length, failures };
  });
  expect(quota.failures).toBeGreaterThan(0);
  const unsavedDraft = "Unsaved after real quota: " + "x".repeat(16 * 1024);
  await page.getByRole("textbox", { name: "Task" }).fill(unsavedDraft);
  await expect(
    page.getByRole("alert").filter({ hasText: "Changes are not saved" }),
  ).toBeVisible();
  expect(
    await page.evaluate((key) => localStorage.getItem(key), historyKey),
  ).toBe(before);
  await page.evaluate(() => localStorage.removeItem("capacity-test-padding"));
  await page.getByRole("button", { name: "Retry saving" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Changes are not saved" }),
  ).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Task" })).toHaveValue(
    unsavedDraft,
  );
  await expect(page.getByAltText("Desktop screenshot")).toHaveCount(10);
  await expect(page.locator("iframe")).toHaveCount(0);
  expect(apiRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
  await testInfo.attach("history-capacity-evidence", {
    body: JSON.stringify(
      {
        sessions: 4,
        captures: 40,
        pngBytes: Buffer.from(png, "base64").length,
        snapshotCharacters: before.length,
        snapshotUtf8Bytes: Buffer.byteLength(before),
        quota,
      },
      null,
      2,
    ),
    contentType: "application/json",
  });
});
