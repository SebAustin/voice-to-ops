import { test, expect } from "@playwright/test";

/**
 * The mock-mode demo path (PLAN.md §9): empty dashboard -> Load demo jobs
 * -> new job -> fixture 001 -> stepper reaches Ready -> report renders ->
 * save -> detail -> email panel -> copy. Plus two negatives: a malformed
 * payload -> error panel with raw-output disclosure; fixture 004 -> three
 * unclear entries, zero findings, no blank screen.
 */

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  // Each test starts from a clean localStorage mirror.
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

test("dashboard loads and shows the genuine empty state", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Voice-to-Ops", level: 1 })).toBeVisible();
  await expect(page.getByText("No jobs yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start your first job" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Load demo jobs" })).toBeVisible();
});

test("Load demo jobs seeds 4 jobs and 11 open actions, with hvac-004's zero-findings row", async ({ page }) => {
  await page.getByRole("button", { name: "Load demo jobs" }).click();

  await expect(page.getByText("4 jobs · 11 open actions")).toBeVisible();
  await expect(page.getByText("– No findings")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset demo data" })).toBeVisible();
});

test("Reset demo data clears back to the empty state", async ({ page }) => {
  await page.getByRole("button", { name: "Load demo jobs" }).click();
  await expect(page.getByText("4 jobs · 11 open actions")).toBeVisible();

  await page.getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.getByText("No jobs yet.")).toBeVisible();
});

test("full demo path: new job -> fixture 001 -> report -> save -> detail -> email -> copy", async ({ page }) => {
  await page.getByRole("button", { name: "+ New Job" }).click();
  await expect(page).toHaveURL(/\/jobs\/new$/);

  await page.getByRole("button", { name: /Rooftop unit red-tagged/ }).click();

  await expect(page.getByText("Report ready.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Findings 5")).toBeVisible();
  await expect(page.getByText("Action items 6")).toBeVisible();
  await expect(page.getByText("Materials 3")).toBeVisible();
  await expect(page.getByText("Unclear 0")).toBeVisible();

  await page.getByRole("button", { name: "Save Job" }).click();
  await expect(page).toHaveURL(/\/jobs\/job-/);

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Rooftop unit red-tagged");
  await expect(page.getByText("Findings (5)")).toBeVisible();
  await expect(page.getByText("safety")).toBeVisible();
  await expect(page.getByText("Nothing outstanding.")).toBeVisible();

  await page.getByRole("button", { name: "Draft Follow-up Email" }).click();
  await expect(page.getByRole("heading", { name: "Follow-up email" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "To", exact: true })).toBeFocused();

  await page.getByRole("button", { name: "Copy to clipboard" }).click();
  await expect(page.getByText("Copied to clipboard.")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Follow-up email" })).toBeHidden();
});

test("a malformed AI response shows the error panel with a raw-output disclosure, never a partial report", async ({
  page,
}) => {
  await page.getByRole("button", { name: "+ New Job" }).click();
  await page.getByRole("button", { name: "Simulate malformed output (demo)" }).click();

  await expect(
    page.getByRole("heading", { name: "The structured report didn't come back in the expected format." }),
  ).toBeVisible();
  await expect(page.getByText("This is a validation error, not a lost transcript")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save Job" })).toHaveCount(0);

  await page.getByRole("button", { name: /View raw output/ }).click();
  await expect(page.locator(".capture-screen__raw-output pre")).toBeVisible();
});

test("transcription-failed panel offers both Retry and Choose different file, and Retry re-attempts the same input", async ({
  page,
}) => {
  let transcribeCalls = 0;
  await page.route("**/api/transcribe", async (route) => {
    transcribeCalls += 1;
    await route.continue();
  });

  await page.goto("/jobs/new");
  // An unsupported extension fails the route's MIME/extension allowlist
  // (see src/app/api/transcribe/route.ts) — a real, deterministic way to
  // reach `error-transcribe` without a live provider.
  const buffer = Buffer.from("not actually audio");
  await page.locator('input[type="file"]').setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer });

  await expect(page.getByRole("heading", { name: "Transcription failed." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose different file" })).toBeVisible();

  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Transcription failed." })).toBeVisible();
  expect(transcribeCalls).toBeGreaterThanOrEqual(2);
});

test("fixture 004 renders three unclear entries and zero findings, never a blank screen", async ({ page }) => {
  await page.getByRole("button", { name: "+ New Job" }).click();
  await page.getByRole("button", { name: /Interrupted, low-information/ }).click();

  await expect(page.getByText("Report ready.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Findings 0")).toBeVisible();

  await page.getByRole("button", { name: "Save Job" }).click();
  await expect(page).toHaveURL(/\/jobs\/job-/);

  await expect(page.getByText("Findings (0)")).toBeVisible();
  await expect(page.getByText("No findings recorded on this visit.")).toBeVisible();
  await expect(page.getByText("Not determined on this visit (3)")).toBeVisible();
});

test("real file upload — bytes travel end to end through /api/transcribe (M5 contract)", async ({ page }) => {
  await page.goto("/jobs/new");
  const buffer = Buffer.from("fake audio bytes, contents are ignored in mock mode");
  await page.locator('input[type="file"]').setInputFiles({ name: "site-note-002.wav", mimeType: "audio/wav", buffer });

  await expect(page.getByText("Report ready.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Findings 1")).toBeVisible();
});
