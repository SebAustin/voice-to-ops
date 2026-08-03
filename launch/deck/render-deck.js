/**
 * Renders launch/deck/deck.html to:
 *   - launch/deck/slides/slide-01.png ... slide-09.png  (1920x1080 each)
 *   - launch/deck/deck.pdf                               (9 pages, print CSS)
 *
 * Uses the Playwright install already present in prototype/node_modules —
 * does not modify anything under prototype/.
 *
 * Run from the repo root:
 *   node "launch/deck/render-deck.js"
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require(path.join(
  __dirname,
  "..",
  "..",
  "prototype",
  "node_modules",
  "playwright"
));

const SLIDE_COUNT = 9;
const SLIDES_DIR = path.join(__dirname, "slides");

async function renderSlidePngs(browser, htmlPath) {
  fs.mkdirSync(SLIDES_DIR, { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });

  for (let i = 1; i <= SLIDE_COUNT; i++) {
    await page.goto(`${htmlPath}?slide=${i}`, { waitUntil: "load" });
    // The nav-hint chip is a screen affordance; keep it out of exported stills
    // (print CSS already hides it in the PDF path).
    await page.addStyleTag({ content: ".nav-hint { display: none !important; }" });
    await page.waitForTimeout(120); // let the data-driven slide builders run
    const filename = `slide-${String(i).padStart(2, "0")}.png`;
    await page.screenshot({
      path: path.join(SLIDES_DIR, filename),
      clip: { x: 0, y: 0, width: 1920, height: 1080 },
    });
    console.log(`Wrote slides/${filename}`);
  }

  await page.close();
}

async function renderPdf(browser, htmlPath) {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  await page.goto(htmlPath, { waitUntil: "load" });
  await page.waitForTimeout(150);
  await page.emulateMedia({ media: "print" });
  await page.pdf({
    path: path.join(__dirname, "deck.pdf"),
    width: "1920px",
    height: "1080px",
    printBackground: true,
    preferCSSPageSize: false,
    margin: { top: 0, bottom: 0, left: 0, right: 0 },
  });
  await page.close();
  console.log("Wrote deck.pdf (9 pages).");
}

async function render() {
  const htmlPath = "file://" + path.join(__dirname, "deck.html");
  const browser = await chromium.launch();
  await renderSlidePngs(browser, htmlPath);
  await renderPdf(browser, htmlPath);
  await browser.close();
}

render().catch((err) => {
  console.error(err);
  process.exit(1);
});
