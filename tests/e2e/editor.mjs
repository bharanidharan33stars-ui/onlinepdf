// End-to-end editor test against the exported static site.
// Usage: node tests/e2e/editor.mjs <sample.pdf> <image.png>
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
const imagePath = process.argv[3];
if (!sample || !imagePath) throw new Error("Usage: node tests/e2e/editor.mjs <sample.pdf> <image.png>");
const exportedPath = join(TMP, "e2e-exported.pdf");
const extractedPath = join(TMP, "e2e-extracted.pdf");

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const pageErrors = [];
// Vercel injects /_vercel/insights/script.js on its platform; it 404s when the
// production export is served locally, which is expected.
const VERCEL_ANALYTICS = /\/_vercel\/insights\//;
page.on("pageerror", (error) => pageErrors.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  if (message.type() !== "error" || VERCEL_ANALYTICS.test(message.location().url)) return;
  pageErrors.push(`console: ${message.text()}`);
});

const step = (name) => console.log(`\n• ${name}`);
const pageEl = () => page.locator('[data-testid="pdf-page"]').first();
const pages = () => page.locator('ul[aria-label="Page thumbnails"] li');
const props = () => page.locator('aside[aria-label="Properties panel"]');
const toolbar = () => page.locator('header[aria-label="Editor toolbar"]');
const toolButton = (name) => page.locator('nav[aria-label="Editing tools"] button:visible').filter({ hasText: new RegExp(`^${name}$`) }).first();
const undoLabel = () => toolbar().locator('button[aria-label^="Undo"]').getAttribute("aria-label");
const redoLabel = () => toolbar().locator('button[aria-label^="Redo"]').getAttribute("aria-label");

async function dragOnPage(from, to, steps = 10) {
  const box = await pageEl().boundingBox();
  assert(box, "page is visible");
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i += 1) {
    await page.mouse.move(box.x + from.x + ((to.x - from.x) * i) / steps, box.y + from.y + ((to.y - from.y) * i) / steps);
  }
  await page.mouse.up();
}

async function clickPage(x, y) {
  const box = await pageEl().boundingBox();
  assert(box, "page is visible");
  await page.mouse.click(box.x + x, box.y + y);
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

try {
  step("open editor and upload the sample PDF");
  await page.goto(`${BASE}/editor/`, { waitUntil: "networkidle" });
  await page.setInputFiles('[data-testid="pdf-upload-input"]', sample);
  await page.waitForSelector('[data-testid="pdf-page"]', { timeout: 40000 });
  assert.equal(await pages().count(), 3, "3 thumbnails");
  await page.waitForTimeout(1500);

  step("zoom controls");
  const zoomText = () => toolbar().locator("button").filter({ hasText: "%" }).first().innerText();
  const before = parseInt(await zoomText(), 10);
  await toolbar().locator('button[aria-label="Zoom in"]').click();
  const after = parseInt(await zoomText(), 10);
  assert(after > before, `zoom increased (${before} -> ${after})`);

  step("add a text annotation");
  await toolButton("Text").click();
  await clickPage(120, 220);
  const draft = page.locator('textarea[aria-label="New text"]');
  await draft.waitFor({ timeout: 5000 });
  await draft.fill("Hello from E2E");
  await draft.press("Control+Enter");
  await page.locator('[data-testid="pdf-page"]').first().getByText("Hello from E2E").waitFor({ timeout: 5000 });
  assert.match((await undoLabel()) ?? "", /Add text/);
  assert.equal(await props().getByText("Text", { exact: true }).count() > 0, true, "text properties shown");

  step("edit text size from the properties panel");
  const sizeInput = props().locator("label", { hasText: "Size" }).locator("input");
  await sizeInput.fill("28");
  await sizeInput.blur();
  const fontSize = await page.locator('[data-testid="pdf-page"]').first().getByText("Hello from E2E").evaluate((el) => getComputedStyle(el).fontSize);
  assert.equal(fontSize, "28px", "preview font size follows the property");

  step("move the text annotation");
  const textBox = await page.locator('[data-testid="pdf-page"]').first().getByText("Hello from E2E").boundingBox();
  const xBefore = parseFloat(await props().locator("label", { hasText: /^X/ }).first().locator("input").inputValue());
  await page.mouse.move(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(textBox.x + textBox.width / 2 + 60, textBox.y + textBox.height / 2 + 30, { steps: 8 });
  await page.mouse.up();
  const xAfter = parseFloat(await props().locator("label", { hasText: /^X/ }).first().locator("input").inputValue());
  assert(xAfter > xBefore + 20, `annotation moved (${xBefore} -> ${xAfter})`);

  step("draw a shape");
  await toolButton("Shapes").click();
  await dragOnPage({ x: 100, y: 400 }, { x: 250, y: 500 });
  assert.match((await undoLabel()) ?? "", /Add shape/);

  step("draw freehand with the pen");
  await toolButton("Draw").click();
  await dragOnPage({ x: 300, y: 300 }, { x: 380, y: 360 }, 16);
  assert.match((await undoLabel()) ?? "", /Draw/);

  step("highlight a rectangle");
  await toolButton("Highlight").click();
  await props().getByRole("radio", { name: "Rectangle" }).click();
  await dragOnPage({ x: 100, y: 550 }, { x: 300, y: 600 });
  assert.match((await undoLabel()) ?? "", /Add highlight/);

  step("add whiteout and redaction boxes");
  await toolButton("Whiteout").click();
  await dragOnPage({ x: 350, y: 550 }, { x: 450, y: 600 });
  assert.match((await undoLabel()) ?? "", /Add whiteout/);
  await toolButton("Redact").click();
  await dragOnPage({ x: 100, y: 650 }, { x: 200, y: 700 });
  assert.match((await undoLabel()) ?? "", /Add redaction/);

  step("erase the redaction and undo/redo");
  await toolButton("Erase").click();
  await clickPage(150, 675);
  assert.match((await redoLabel()) ?? "", /Redo Erase|Redo/);
  await page.keyboard.press("Control+z");
  assert.match((await redoLabel()) ?? "", /Redo Erase objects/);
  await page.keyboard.press("Control+y");
  assert.match((await undoLabel()) ?? "", /Undo Erase objects/);

  step("insert an image");
  await page.locator('input[aria-label="Choose an image to insert"]').first().setInputFiles(imagePath);
  await page.waitForTimeout(300);
  await clickPage(300, 700);
  assert((await page.locator('[data-testid="pdf-page"]').first().locator("img").count()) >= 1, "image annotation rendered");

  step("create and place a drawn signature");
  await toolButton("Sign").click();
  const dialog = page.getByRole("dialog", { name: /Add your signature/i });
  await dialog.waitFor();
  const pad = dialog.locator("canvas");
  const padBox = await pad.boundingBox();
  await page.mouse.move(padBox.x + 80, padBox.y + 100);
  await page.mouse.down();
  for (const [dx, dy] of [[40, 30], [80, -20], [120, 25], [160, -10]]) {
    await page.mouse.move(padBox.x + 80 + dx, padBox.y + 100 + dy, { steps: 4 });
  }
  await page.mouse.up();
  await dialog.getByRole("button", { name: /Use signature/i }).click();
  await clickPage(320, 760);
  assert.match((await undoLabel()) ?? "", /Add signature/);

  step("page operations: add, duplicate, delete, rotate, reverse, undo");
  const sidebar = page.locator('aside[aria-label="Pages panel"]');
  await sidebar.getByRole("button", { name: "Add page" }).click();
  assert.equal(await pages().count(), 4, "blank page added");
  await sidebar.getByRole("button", { name: "Duplicate" }).click();
  assert.equal(await pages().count(), 5, "page duplicated");
  await sidebar.getByRole("button", { name: "Delete" }).click();
  assert.equal(await pages().count(), 4, "page deleted");
  await sidebar.getByRole("button", { name: "Rotate right" }).click();
  assert.match((await undoLabel()) ?? "", /Rotate page/);
  await sidebar.getByRole("button", { name: "Reverse" }).click();
  assert.match((await undoLabel()) ?? "", /Reverse page order/);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");

  step("insert pages from another PDF (merge)");
  await sidebar.locator('input[aria-label="Insert pages from another PDF"]').setInputFiles(sample);
  await page.waitForTimeout(800);
  assert.equal(await pages().count(), 7, "3 pages inserted");

  step("export the whole document and verify the worker ran");
  const workersBefore = page.workers().length;
  await toolbar().getByRole("button", { name: "Download", exact: true }).click();
  const exportDialog = page.getByRole("dialog", { name: /Download PDF/i });
  await exportDialog.waitFor();
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 120000 }),
    exportDialog.getByRole("button", { name: "Export PDF", exact: true }).click(),
  ]);
  await download.saveAs(exportedPath);
  await page.waitForTimeout(500);
  const workersAfter = page.workers().length;
  assert(workersAfter > workersBefore, `pdf processing worker started (${workersBefore} -> ${workersAfter})`);
  const exported = await readPdfText(exportedPath);
  assert.equal(exported.numPages, 7, "exported page count");
  assert.match(exported.text, /Hello from E2E/, "added text is in the exported PDF");
  await exportDialog.getByRole("button", { name: "Close", exact: true }).click();

  step("reopen the exported PDF in the editor");
  await toolbar().getByRole("button", { name: "Close document" }).click();
  await page.waitForSelector('[data-testid="upload-dropzone"]');
  await page.setInputFiles('[data-testid="pdf-upload-input"]', exportedPath);
  await page.waitForSelector('[data-testid="pdf-page"]', { timeout: 40000 });
  assert.equal(await pages().count(), 7, "reopened export has 7 pages");

  step("extract a single page via the sidebar");
  await pages().first().locator("button").click();
  const sidebar2 = page.locator('aside[aria-label="Pages panel"]');
  await sidebar2.getByRole("button", { name: "Extract" }).click();
  const extractDialog = page.getByRole("dialog", { name: /Extract/i });
  await extractDialog.waitFor();
  const [download2] = await Promise.all([
    page.waitForEvent("download", { timeout: 120000 }),
    extractDialog.getByRole("button", { name: "Export PDF", exact: true }).click(),
  ]);
  await download2.saveAs(extractedPath);
  const extracted = await readPdfText(extractedPath);
  assert.equal(extracted.numPages, 1, "extracted PDF has one page");

  assert.deepEqual(pageErrors, [], "no browser console errors");

  // Keep a screenshot of the final state for manual review.
  await page.screenshot({ path: join(TMP, "e2e-editor-final.png") });
  console.log("\n✓ Editor E2E passed");
} catch (error) {
  console.error("\n✗ Editor E2E failed:", error);
  await page.screenshot({ path: join(TMP, "e2e-editor-failure.png") }).catch(() => undefined);
  if (pageErrors.length) console.error("Browser errors:", pageErrors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
