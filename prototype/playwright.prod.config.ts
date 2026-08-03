import { defineConfig, devices } from "@playwright/test";

/**
 * Production smoke config — reuses the same e2e/ specs as playwright.config.ts
 * but points at the live Vercel deployment instead of a local dev server.
 *
 * NOT committed as part of routine CI (no webServer block to boot locally);
 * intended for ad-hoc "does prod still work" runs against a real deployment,
 * e.g. `npx playwright test --config=playwright.prod.config.ts`.
 *
 * Known prod differences from the local suite (documented, not defects):
 * - /api/dev/reset-budget intentionally 404s in production (NODE_ENV guard
 *   in src/app/api/dev/reset-budget/route.ts) — not exercised by any spec.
 * - localStorage is per-origin and persists across runs against the same
 *   deployment; every spec already clears it in `beforeEach`, so this is
 *   safe to run repeatedly without manual cleanup.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "https://voice-to-ops-prototype.vercel.app",
    trace: "on-first-retry",
    permissions: ["clipboard-read", "clipboard-write"],
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  // No webServer block — this config targets an already-deployed target.
});
