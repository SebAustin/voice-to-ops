#!/usr/bin/env node
// Renders the title/outro HTML cards to 1920x1080 PNGs via Playwright
// (headless Chromium screenshot -- no external design tool needed).
import { chromium } from "/Users/sebastienhenry/Documents/Hackathons/AI Factory/prototype/node_modules/playwright/index.mjs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_DIR = path.resolve(__dirname, "..", "cards");

const CARDS = ["title", "outro"];

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const name of CARDS) {
    const htmlPath = path.join(CARDS_DIR, `${name}.html`);
    const pngPath = path.join(CARDS_DIR, `${name}.png`);
    await page.goto(pathToFileURL(htmlPath).href);
    await page.screenshot({ path: pngPath });
    console.log(`[cards] wrote ${pngPath}`);
  }
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
