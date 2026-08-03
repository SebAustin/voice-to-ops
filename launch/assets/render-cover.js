/**
 * Renders launch/assets/cover.html to cover.png (1920x1080 @1x) and
 * cover@2x.png (@2x, deviceScaleFactor 2) using the Playwright install
 * that already lives in prototype/node_modules.
 *
 * Run from the repo root:
 *   node "launch/assets/render-cover.js"
 *
 * Requires: prototype/node_modules/playwright (chromium already installed
 * there per the task brief). This script does not modify anything under
 * prototype/ — it only requires playwright as a library.
 */
const path = require("path");
const { chromium } = require(path.join(
  __dirname,
  "..",
  "..",
  "prototype",
  "node_modules",
  "playwright"
));

async function render() {
  const htmlPath = "file://" + path.join(__dirname, "cover.html");
  const browser = await chromium.launch();

  // @1x — exact 1920x1080
  const page1x = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  await page1x.goto(htmlPath, { waitUntil: "load" });
  await page1x.waitForTimeout(150); // let the waveform-building script settle
  await page1x.screenshot({
    path: path.join(__dirname, "cover.png"),
    clip: { x: 0, y: 0, width: 1920, height: 1080 },
  });
  await page1x.close();

  // @2x bonus
  const page2x = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
  });
  await page2x.goto(htmlPath, { waitUntil: "load" });
  await page2x.waitForTimeout(150);
  await page2x.screenshot({
    path: path.join(__dirname, "cover@2x.png"),
    clip: { x: 0, y: 0, width: 1920, height: 1080 },
  });
  await page2x.close();

  await browser.close();
  console.log("Wrote cover.png (1920x1080) and cover@2x.png (3840x2160).");
}

render().catch((err) => {
  console.error(err);
  process.exit(1);
});
