import { defineConfig, devices } from "@playwright/test";

/**
 * One-spec E2E smoke (PLAN.md §6/§9 — "one Playwright spec proves the demo
 * path without a visual-regression suite"). M1 asserts the app shell only;
 * the full mock-mode demo path (Load demo jobs -> ... -> email copy) is
 * layered on in M3.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
    // RM-4 (reviews/2026-07-26-full-review.md) — the clipboard toast now
    // reflects the real `navigator.clipboard.writeText` outcome instead of
    // always claiming success, so the copy-to-clipboard spec needs the
    // browser to actually grant the permission. A real foreground-tab
    // browser session grants this to a genuine user gesture without an
    // explicit prompt; Playwright's automated context does not by default.
    permissions: ["clipboard-read", "clipboard-write"],
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run build && npm run start -- -p 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
