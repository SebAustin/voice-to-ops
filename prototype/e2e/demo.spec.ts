import { test, expect } from "@playwright/test";

/**
 * Placeholder smoke spec (M1). Proves the toolchain and app shell work end
 * to end. Expanded in M3 into the full mock-mode demo path (PLAN.md §9):
 * empty dashboard -> Load demo jobs -> new job -> fixture 001 -> stepper
 * reaches Ready -> report renders -> save -> detail -> email panel -> copy,
 * plus the malformed-payload and fixture-004 negative cases.
 */
test("dashboard loads and shows the genuine empty state", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Voice-to-Ops", level: 1 })).toBeVisible();
  await expect(page.getByText("No jobs yet.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start your first job" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Load demo jobs" })).toBeVisible();
});
