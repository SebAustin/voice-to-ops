import { test, expect, type Locator, type Page } from "@playwright/test";

/**
 * Exercises the README "Manual checklist" (UX-SPEC §6) with real assertions
 * instead of leaving it as an unchecked, never-run list:
 *
 * 1. Keyboard-only pass: reach every interactive control on the demo path
 *    with real `Tab`/`Enter` key presses — not `.focus()`, which would only
 *    prove an element is focusable, not that the actual tab order reaches it.
 * 2. `prefers-reduced-motion: reduce` collapses the token-driven transition
 *    durations to 0 (`src/styles/tokens.css`), verified via
 *    `page.emulateMedia`.
 *
 * The third checklist line — "every state in UX-SPEC §5 is reachable" — is
 * covered by `e2e/demo.spec.ts`'s specs (cited in the README) rather than
 * duplicated here.
 */

async function tabUntilFocused(page: Page, target: Locator, maxPresses = 40): Promise<void> {
  const focusedTarget = page.locator(":focus").and(target);
  for (let i = 0; i < maxPresses; i += 1) {
    if ((await focusedTarget.count()) > 0) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("Could not reach the target element via Tab within the press budget.");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
});

test("keyboard-only pass reaches every control on the demo path with no mouse (UX-SPEC §6)", async ({ page }) => {
  await tabUntilFocused(page, page.getByRole("button", { name: "+ New Job" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/jobs\/new$/);

  await tabUntilFocused(page, page.getByRole("button", { name: /Rooftop unit red-tagged/ }));
  await page.keyboard.press("Enter");
  await expect(page.getByText("Report ready.")).toBeVisible({ timeout: 15_000 });

  await tabUntilFocused(page, page.getByRole("button", { name: "Save Job" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/jobs\/job-/);

  // §6 — "focus never gets lost after an async state change": Job Detail
  // moves focus to its own heading on mount, without a mouse click.
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

  await tabUntilFocused(page, page.getByRole("button", { name: "Draft Follow-up Email" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Follow-up email" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Follow-up email" })).toBeHidden();
});

test("prefers-reduced-motion collapses every token-driven duration to 0 (UX-SPEC §6)", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const durations = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return {
      fast: style.getPropertyValue("--duration-fast").trim(),
      normal: style.getPropertyValue("--duration-normal").trim(),
      slow: style.getPropertyValue("--duration-slow").trim(),
    };
  });

  // Chrome's `getComputedStyle` normalizes a zero time value's unit to "0s"
  // regardless of how it was authored (tokens.css writes `0ms`) — the value
  // is genuinely zero either way, so this asserts the normalized form.
  expect(durations).toEqual({ fast: "0s", normal: "0s", slow: "0s" });
});
