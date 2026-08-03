/**
 * Regenerates the three README screenshots from the LIVE deployment
 * (https://voice-to-ops-prototype.vercel.app by default), using the
 * Playwright install that already lives in prototype/node_modules — same
 * pattern as launch/assets/render-cover.js. This does not modify anything
 * under prototype/; it only requires playwright as a library.
 *
 * Run from the repo root:
 *   node "docs/images/capture-screenshots.js"
 *
 * Override the target with PLAYWRIGHT_BASE_URL, e.g. to shoot localhost:
 *   PLAYWRIGHT_BASE_URL=http://localhost:3000 node "docs/images/capture-screenshots.js"
 *
 * Writes:
 *   docs/images/dashboard-demo-jobs.png   — dashboard with the 4 seeded demo jobs
 *   docs/images/job-detail-report.png     — job #0417's report (severity + evidence)
 *   docs/images/capture-pipeline.png      — Capture screen mid-pipeline (stepper active)
 */
const path = require("path");
const { chromium } = require(path.join(
  __dirname,
  "..",
  "..",
  "prototype",
  "node_modules",
  "playwright",
));

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "https://voice-to-ops-prototype.vercel.app";
const VIEWPORT = { width: 1600, height: 1000 };

async function shootDashboard(context) {
  const page = await context.newPage();
  page.on("dialog", (d) => d.accept());
  await page.goto(BASE_URL, { waitUntil: "networkidle" });

  // Get to a known state: if jobs already exist on this origin (from a prior
  // run or the e2e suite), reset first so the empty-state "Load demo jobs"
  // button is reachable.
  const resetButton = page.getByRole("button", { name: "Reset demo data" });
  if (await resetButton.isVisible().catch(() => false)) {
    await resetButton.click();
    await page.getByText("No jobs yet.").waitFor({ state: "visible" });
  }

  await page.getByRole("button", { name: "Load demo jobs" }).click();
  await page.getByText("Building B rooftop unit 3").waitFor({ state: "visible" });
  await page.screenshot({ path: path.join(__dirname, "dashboard-demo-jobs.png") });
  return page;
}

async function shootJobDetail(page) {
  // Job #0417 = fixture "hvac-001-rtu-critical" (src/features/jobs/demoSeed.ts).
  await page.getByRole("link", { name: /Building B rooftop unit 3/ }).click();
  await page.waitForURL(/\/jobs\/hvac-001-rtu-critical/);
  await page.getByRole("button", { name: "Draft Follow-up Email" }).waitFor({ state: "visible" });
  await page.getByText(/Findings \(/).waitFor({ state: "visible" });
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: path.join(__dirname, "job-detail-report.png"), fullPage: true });
}

async function shootCapturePipeline(context) {
  const page = await context.newPage();
  // Artificially slow the two mock API calls so the pipeline stepper's
  // "active" state is actually catchable in a screenshot — mock responses
  // otherwise resolve in a single render frame. This only delays the
  // browser's view of the response; it does not change app code.
  await page.route("**/api/transcribe", async (route) => {
    await new Promise((r) => setTimeout(r, 1200));
    await route.continue();
  });
  await page.route("**/api/structure", async (route) => {
    await new Promise((r) => setTimeout(r, 1800));
    await route.continue();
  });

  await page.goto(`${BASE_URL}/jobs/new`, { waitUntil: "networkidle" });
  // hvac-001-rtu-critical's demo-fixture-picker button label (fixtures/hvac-001-rtu-critical.json).
  await page.getByRole("button", { name: "Rooftop unit red-tagged for a cracked heat exchanger" }).click();
  await page.getByText("Transcribing with Speechmatics…").waitFor({ state: "visible" });
  await page.screenshot({ path: path.join(__dirname, "capture-pipeline.png") });
  await page.close();
}

async function run() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: VIEWPORT });

  const dashboardPage = await shootDashboard(context);
  await shootJobDetail(dashboardPage);
  await shootCapturePipeline(context);

  await browser.close();
  console.log("Wrote dashboard-demo-jobs.png, job-detail-report.png, capture-pipeline.png to docs/images/");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
