// Quick browser smoke test for the exported site.
// Usage: node tests/e2e/smoke.mjs <sample.pdf>   (requires `npm start` on port 3100)
import { chromium } from "playwright-core";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:3100";
const sample = process.argv[2];
if (!sample) throw new Error("Pass a sample PDF path");

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
// Vercel injects /_vercel/insights/script.js on its platform; it 404s when the
// production export is served locally, which is expected.
const VERCEL_ANALYTICS = /\/_vercel\/insights\//;
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  if (message.type() !== "error" || VERCEL_ANALYTICS.test(message.location().url)) return;
  errors.push(`console: ${message.text()}`);
});

await page.goto(`${BASE}/editor/`, { waitUntil: "networkidle" });
console.log("title:", await page.title());

await page.setInputFiles('[data-testid="pdf-upload-input"]', sample);
await page.waitForSelector('[data-testid="pdf-page"]', { timeout: 40000 });
console.log("pages:", await page.locator('[data-testid="pdf-page"]').count());
await page.waitForTimeout(2500);

const painted = await page.locator('[data-testid="pdf-page"]').first().evaluate((el) => {
  const canvas = el.querySelector("canvas");
  if (!canvas) return null;
  const ctx = canvas.getContext("2d");
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let nonWhite = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) nonWhite += 1;
  }
  return { width: canvas.width, height: canvas.height, nonWhite };
});
console.log("canvas:", painted);
console.log("errors:", errors.length ? errors : "none");

await page.screenshot({ path: "C:/Users/Mac/AppData/Local/Temp/opencode/editor-smoke.png" });
await browser.close();
