// Copies the PDF.js worker into /public so it is served as a static asset.
// Runs automatically after install; also invoked manually with `node scripts/copy-pdf-worker.mjs`.
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(root, "node_modules", "pdfjs-dist", "build");
const outDir = join(root, "public");

if (!existsSync(srcDir)) {
  console.warn("[copy-pdf-worker] pdfjs-dist is not installed yet; skipping.");
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });

const candidates = readdirSync(srcDir).filter(
  (name) => /^pdf\.worker(\.min)?\.mjs$/.test(name) || /^pdf\.worker(\.min)?\.js$/.test(name),
);

const preferred =
  candidates.find((name) => name === "pdf.worker.min.mjs") ??
  candidates.find((name) => name === "pdf.worker.mjs") ??
  candidates[0];

if (!preferred) {
  console.error("[copy-pdf-worker] No PDF.js worker found in pdfjs-dist/build.");
  process.exit(1);
}

copyFileSync(join(srcDir, preferred), join(outDir, "pdf.worker.min.mjs"));
console.log(`[copy-pdf-worker] Copied ${preferred} -> public/pdf.worker.min.mjs`);
