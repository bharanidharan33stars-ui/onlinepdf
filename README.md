# PDFCraft

A free, client-side PDF editor and toolkit. Open a PDF, annotate and organize it, then export it again. Nothing is uploaded: every document is processed in your browser.

Built with **Next.js (App Router)**, **React 19**, **TypeScript (strict)**, **Tailwind CSS v4**, **PDF.js**, **pdf-lib** (`@cantoo/pdf-lib`), and **Zustand**.

---

## Features

### PDF editor (`/editor`)

- Multi-page PDF.js rendering with lazy page loading, render cancellation and crisp re-rendering after zoom.
- Page management: thumbnails, multi-select, drag-to-reorder, insert a PDF, blank pages, duplicate, delete, rotate, reverse, extract/split/download pages.
- Annotations: text, images, drawn/uploaded signatures, shapes (rectangle, ellipse, triangle, line, arrow), freehand pen and highlighter, text-selection and rectangular highlights, whiteout, secure redaction, eraser.
- Move, resize and rotate objects; per-kind property panel (font, size, color, alignment, stroke, fill, opacity, …).
- Undo/redo without storing PDF binaries in history; drag operations are grouped into a single history step.
- Export all or selected pages, optional AES-256 password protection, progress reporting, and a download that preserves page order, rotation and inserted sources.

### 15 standalone tools

Merge, split, compress, rotate, delete pages, extract pages, reorder pages, add page numbers, add watermark, images → PDF, PDF → PNG, PDF → JPG, protect with password, unlock with password, and metadata editing.

---

## Getting started

Requirements: **Node.js 20.9+** and npm.

```bash
npm install          # also copies the PDF.js worker into public/
npm run dev          # http://localhost:3000
```

Open <http://localhost:3000> for the homepage or <http://localhost:3000/editor> for the editor.

### Scripts

| Script              | What it does                                                       |
| ------------------- | ------------------------------------------------------------------ |
| `npm run dev`       | Development server (Turbopack).                                     |
| `npm run build`     | Static export to `out/` (plus RSC payload flattening).              |
| `npm start`         | Serves the exported `out/` folder locally (`PORT` to change).       |
| `npm run lint`      | ESLint (Next.js core-web-vitals + TypeScript rules).                |
| `npm run typecheck` | `tsc --noEmit`.                                                     |
| `npm test`          | Vitest unit tests.                                                 |
| `npm run postinstall` | Copies `pdf.worker.min.mjs` from `pdfjs-dist` into `public/`.     |

---

## Deployment (Cloudflare)

The app is a **fully static export**: `next.config.ts` sets `output: "export"`, `images.unoptimized`, and `trailingSlash: true`, so `npm run build` writes a deployable site to `out/`. There are no API routes, server actions or server functions.

### Workers (recommended; what `wrangler.jsonc` is for)

`wrangler.jsonc` deploys the app as **Workers static assets** straight from `out/` (with `not_found_handling: "404-page"` and `_headers` support). It deliberately does **not** use the OpenNext adapter: OpenNext expects a server build (`.next/standalone`), which a static export does not produce.

1. Push the project to a Git repository.
2. In **Workers & Pages**, connect the repository to your Worker (the config uses `pdfonlinein`; keep it in sync with the dashboard name).
3. Use **Build command** `npm run build` and **Deploy command** `npx wrangler deploy` (Wrangler reads `wrangler.jsonc` and uploads `out/`). If the dashboard asks for an output directory, set it to `out`.
4. Add `NODE_VERSION=22` (or newer) as an environment variable if the default Node version is below 20.9.
5. Deploy. Add a custom domain in the Worker settings if desired.

Or deploy manually:

```bash
npm run build
npx wrangler deploy
```

### Pages (alternative)

Create a Pages project from the repository with build command `npm run build` and output directory `out`, or upload a build directly with `npx wrangler pages deploy out --project-name pdfonline`.

Notes:

- `public/_headers` is copied to `out/_headers` and configures long-lived caching for `/_next/static/*`, `/fonts/*` and the PDF worker, plus `nosniff` / referrer headers. Both Workers static assets and Pages support it.
- `trailingSlash: true` emits `route/index.html`, which static hosts serve unambiguously.
- `scripts/flatten-rsc-payloads.mjs` runs after the build and copies Next's nested RSC payload files to the dotted paths the client prefetches, so prefetching does not 404 on a plain static host.
- No `compatibility_flags` or `nodejs_compat` are required because the deployment has no server-side code.
- `npm start` serves the same `out/` folder locally so you can verify the production build before deploying.

---

## Project structure

```
app/                 Routes: /, /editor, /tools/[slug], error + not-found
components/
  editor/            Editor UI (toolbar, canvas, page view, panels, dialogs)
  tools/             The 15 tool components and shared tool UI
  ui/                Buttons, modals, form controls, feedback primitives
  pdf/               Lazy page thumbnail
lib/
  config.ts          Central limits/defaults (file size, zoom, fonts, colors)
  editor/            Zustand stores, history, text layout, export service, sources
  pdf/               PDF.js loading/rendering, pdf-lib export, page mapping,
                     operations, compression, fonts, worker client/protocol
  tools/registry.ts  Tool metadata and aliases
workers/pdf-worker.ts  Web Worker entry for pdf-lib processing
types/               Domain types (editor and PDF)
scripts/             Worker copy, RSC payload flattening, static preview server
tests/unit/          Vitest unit tests
tests/e2e/           Playwright scripts using the system Chrome
public/              Inter fonts, PDF.js worker, _headers
```

### How the editor works

- **Coordinate model.** Annotations are stored in each page's *display space*: top-left origin, y down, PDF points, after the page's total rotation. Pages keep `baseRotation` (from the source) plus a user `rotation`. On export the geometry is mapped back into PDF user space, including crop-box offsets and object rotation.
- **Sources.** PDF.js document proxies live outside React state in `lib/editor/source-registry.ts`; only serializable page descriptors, source bytes/passwords and annotations are kept in the Zustand store.
- **History.** Undo/redo snapshots contain pages and annotations only — never PDF binaries. Interactive drags use `beginTransaction` / live updates / `commitTransaction` so one gesture is one undo step.
- **Rendering.** Each page renders through PDF.js into a canvas sized to the current zoom and device pixel ratio (capped at 2). Pages render only when near the viewport, in-flight renders are cancelled, and re-rendering during zoom is debounced while the CSS size updates immediately.
- **Export.** Pages containing secure redactions are first rasterized with the redaction boxes burned into the pixels. The job (page tree, annotations, optional encryption/metadata) is then processed by a Web Worker running pdf-lib, with a main-thread fallback if workers are unavailable. The result is downloaded as a Blob via an object URL that is revoked afterwards.

---

## Privacy

- Documents are opened, edited and saved **entirely in your browser**. There is no backend, no upload endpoint, no account and no analytics.
- File contents are never logged. The only network requests are for the app's own static assets (JS/CSS, fonts and the PDF worker).
- Exported files are generated locally and downloaded directly.

## Supported operations and limitations

Supported: opening (also password-protected) PDFs, adding/editing/moving/resizing/rotating/deleting new objects, text and rectangular highlights, visual whiteout, secure redaction, page insert/delete/duplicate/reorder/rotate/extract/split, merging multiple PDFs, password protection/removal, metadata editing, compression, watermark and page numbers, images → PDF, PDF → PNG/JPG.

Known limitations:

- **Existing PDF text cannot be edited like a word processor.** The editor adds new content on top of the page and manages pages; it does not reflow or rewrite text already in the document.
- **Whiteout is visual only.** It covers content but does not remove it. Use **redaction** for sensitive data: pages with redactions are flattened to an image on export, which permanently removes the covered content (and makes the rest of that page non-selectable).
- No OCR, no AcroForm filling, no digital-certificate signing, and no conversion from other office formats.
- Very large or malformed PDFs may be rejected by the size limit (`MAX_FILE_SIZE_MB` in `lib/config.ts`, 150 MB by default) or fail to parse. Errors are reported inline without leaking document content.
- Encrypted exports use a password you choose; there is no password recovery.

---

## Testing

Unit tests (fast, no browser):

```bash
npm test
npm run typecheck
npm run lint
```

End-to-end tests use `playwright-core` with an installed Chrome (`CHROME_PATH` overrides the default path) against the exported site:

```bash
node tests/e2e/make-fixtures.mjs      # sample.pdf, large.pdf, broken.pdf, stamp.png
npm run build
npm start                            # serves out/ on http://localhost:3000 (or PORT=3100 npm start)

# in another terminal
BASE_URL=http://localhost:3100 node tests/e2e/editor.mjs tests/e2e/artifacts/sample.pdf tests/e2e/artifacts/stamp.png
BASE_URL=http://localhost:3100 node tests/e2e/app.mjs tests/e2e/artifacts/sample.pdf tests/e2e/artifacts/large.pdf tests/e2e/artifacts/broken.pdf
```

The editor suite covers upload/rendering, zoom, text + properties + move, shapes, freehand, highlights, whiteout/redaction, eraser and undo/redo, images, drawn signatures, page operations, merging, worker-based export, reopening the export, and extracting a page. The app suite covers all tool pages, aliases, invalid files, a 40-page document with lazy rendering, mobile layout/drawers, and the merge tool. On Windows, use `$env:BASE_URL="..."` instead of the inline variable.

---

## Configuration notes

- Limits, zoom range, default fonts/colors and canvas guards live in `lib/config.ts`.
- UI fonts are the Inter variable WOFF2 files in `public/fonts`; exported PDF text embeds the static Inter TTFs through fontkit. Times and Courier use the standard PDF fonts.
- The PDF.js worker is served from `/pdf.worker.min.mjs` (copied by `postinstall`); the pdf-lib processing worker is bundled from `workers/pdf-worker.ts`.
- Deployment assumes a modern browser with Web Workers, Canvas 2D and `Blob`/object URL support.
