// End-to-end checks for the wider app: tool pages, aliases, invalid files,
// large documents, mobile layout and the merge tool.
// Usage: node tests/e2e/app.mjs <sample.pdf> <large.pdf> <broken.pdf>
// Requires `npm start` (port 3100) or BASE_URL pointing at the exported site.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = process.env.BASE_URL || "http://localhost:3100";
const TMP = tmpdir();
const sample = process.argv[2];
const large = process.argv[3];
const broken = process.argv[4];
if (!sample || !large || !broken) throw new Error("Pass <sample.pdf> <large.pdf> <broken.pdf>");

const TOOL_PATHS = [
  "merge-pdf",
  "split-pdf",
  "compress-pdf",
  "rotate-pdf",
  "delete-pdf-pages",
  "extract-pdf-pages",
  "reorder-pdf-pages",
  "add-page-numbers",
  "add-watermark",
  "images-to-pdf",
  "pdf-to-png",
  "pdf-to-jpg",
  "protect-pdf",
  "unlock-pdf",
  "pdf-metadata",
];

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

// Vercel injects /_vercel/insights/script.js on its platform; it 404s when the
// production export is served locally, which is expected.
const VERCEL_ANALYTICS = /\/_vercel\/insights\//;

function trackErrors(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() !== "error" || VERCEL_ANALYTICS.test(message.location().url)) return;
    errors.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && !VERCEL_ANALYTICS.test(response.url())) errors.push(`http ${response.status()}: ${response.url()}`);
  });
  return errors;
}

async function readPdfText(path) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const data = new Uint8Array(await readFile(path));
  const loadingTask = getDocument({ data, useSystemFonts: true, disableFontFace: true });
  const doc = await loadingTask.promise;
  const text = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const content = await doc.getPage(i).then((p) => p.getTextContent());
    text.push(content.items.map((item) => item.str).join(" "));
  }
  const result = { numPages: doc.numPages, text: text.join("\n") };
  await loadingTask.destroy();
  return result;
}

const step = (name) => console.log(`\n• ${name}`);

try {
  step("every tool page and the home page load without errors");
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const errors = trackErrors(page);
    const response = await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    assert.equal(response.status(), 200);
    assert.match(await page.locator("h1").first().innerText(), /Edit PDF Files Online for Free/);
    assert.deepEqual(errors, [], "home page has no browser errors");

    for (const slug of TOOL_PATHS) {
      errors.length = 0;
      const res = await page.goto(`${BASE}/tools/${slug}/`, { waitUntil: "networkidle" });
      assert.equal(res.status(), 200, `${slug} returns 200`);
      const heading = await page.locator("h1").first().innerText();
      assert(heading.trim().length > 0, `${slug} renders a heading`);
      await page.waitForTimeout(250);
      assert.deepEqual(errors, [], `${slug} has no browser errors`);
    }
    await context.close();
  }

  step("tool aliases redirect to the canonical page");
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    trackErrors(page);
    await page.goto(`${BASE}/tools/jpg-to-pdf/`, { waitUntil: "networkidle" });
    await page.waitForURL(/\/tools\/images-to-pdf\/?/, { timeout: 15000 });
    assert.match(page.url(), /images-to-pdf/);
    await context.close();
  }

  step("invalid PDF shows a friendly error");
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    trackErrors(page);
    await page.goto(`${BASE}/editor/`, { waitUntil: "networkidle" });
    await page.setInputFiles('[data-testid="pdf-upload-input"]', broken);
    await page.getByText(/valid PDF|corrupted|header is missing/i).first().waitFor({ timeout: 15000 });
    await context.close();
  }

  step("large PDF renders lazily and keeps working while scrolling");
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = trackErrors(page);
    await page.goto(`${BASE}/editor/`, { waitUntil: "networkidle" });
    await page.setInputFiles('[data-testid="pdf-upload-input"]', large);
    await page.waitForSelector('[data-testid="pdf-page"]', { timeout: 40000 });
    assert.equal(await page.locator('[data-testid="pdf-page"]').count(), 40, "40 pages");
    await page.waitForTimeout(1500);
    const renderedAtTop = await page.locator('[data-testid="pdf-page"] canvas[data-rendered="true"]').count();
    assert(renderedAtTop > 0, "visible pages rendered");
    assert(renderedAtTop < 40, `not all 40 pages are rendered up front (${renderedAtTop})`);
    await page.locator('[data-testid="editor-scroll"]').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.locator('[data-testid="pdf-page"]').last().locator('canvas[data-rendered="true"]').waitFor({ timeout: 30000 });
    const renderedAtBottom = await page.locator('[data-testid="pdf-page"] canvas[data-rendered="true"]').count();
    assert(renderedAtBottom > renderedAtTop, `scrolling rendered more pages (${renderedAtTop} -> ${renderedAtBottom})`);
    assert.deepEqual(errors, [], "no browser errors with the large document");
    await context.close();
  }

  step("mobile layout: bottom tool bar, drawers and text entry");
  {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    const errors = trackErrors(page);
    await page.goto(`${BASE}/editor/`, { waitUntil: "networkidle" });
    await page.setInputFiles('[data-testid="pdf-upload-input"]', sample);
    await page.waitForSelector('[data-testid="pdf-page"]', { timeout: 40000 });
    assert.equal(await page.locator('nav[aria-label="Editing tools"]:visible').count(), 1, "one visible tool nav");
    assert.equal(await page.locator('nav[aria-label="Editing tools"]:visible').evaluate((el) => el.className.includes("border-t")), true, "bottom tool bar on mobile");
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    assert(noOverflow, "no horizontal page overflow");

    await page.getByRole("button", { name: "Toggle pages panel" }).click();
    await page.locator('aside[aria-label="Pages panel"]').waitFor();
    await page.getByRole("button", { name: "Close pages panel" }).click();
    await page.locator('aside[aria-label="Pages panel"]').waitFor({ state: "detached" });

    await page.getByRole("button", { name: "Toggle properties panel" }).click();
    await page.locator('aside[aria-label="Properties panel"]').waitFor();
    await page.getByRole("button", { name: "Close properties panel" }).click();
    await page.locator('aside[aria-label="Properties panel"]').waitFor({ state: "detached" });

    const toolButton = page.locator('nav[aria-label="Editing tools"] button:visible').filter({ hasText: /^Text$/ }).first();
    await toolButton.click();
    const box = await page.locator('[data-testid="pdf-page"]').first().boundingBox();
    await page.mouse.click(box.x + 90, box.y + 140);
    const draft = page.locator('textarea[aria-label="New text"]');
    await draft.waitFor();
    await draft.fill("Mobile text");
    await draft.press("Control+Enter");
    await page.locator('[data-testid="pdf-page"]').first().getByText("Mobile text").waitFor();
    assert.deepEqual(errors, [], "no browser errors on mobile");
    await page.screenshot({ path: join(TMP, "e2e-mobile.png") });
    await context.close();
  }

  step("merge tool combines two PDFs");
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    const errors = trackErrors(page);
    await page.goto(`${BASE}/tools/merge-pdf/`, { waitUntil: "networkidle" });
    await page.locator('[data-testid="tool-dropzone"] input[type="file"]').setInputFiles([sample, sample]);
    await page.locator('[data-testid="merge-list"] li').nth(1).waitFor({ timeout: 30000 });
    assert.equal(await page.locator('[data-testid="merge-list"] li').count(), 2);
    await page.locator('[data-testid="merge-submit"]').click();
    await page.locator('[data-testid="tool-result"]').waitFor({ timeout: 60000 });
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 30000 }),
      page.getByRole("button", { name: /Download merged PDF/i }).click(),
    ]);
    const mergedPath = join(TMP, "e2e-merged.pdf");
    await download.saveAs(mergedPath);
    const merged = await readPdfText(mergedPath);
    assert.equal(merged.numPages, 6, "merged PDF has 6 pages");
    assert.match(merged.text, /Sample document/);
    assert.deepEqual(errors, [], "no browser errors in the merge tool");
    await context.close();
  }

  console.log("\n✓ App E2E passed");
} catch (error) {
  console.error("\n✗ App E2E failed:", error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
