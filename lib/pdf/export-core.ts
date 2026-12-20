import {
  PDFDocument,
  PDFImage,
  PDFInvalidObject,
  PDFPage,
  degrees,
} from "@cantoo/pdf-lib";
import type { Annotation, EditorPage, ImageAnnotation, SignatureAnnotation } from "@/types/editor";
import type { EncryptSettings, ExportPageGeometry } from "@/types/pdf";
import { dataUrlToBytes } from "@/lib/utils";
import { FontBook, type InterFontSet } from "./fonts";
import { drawPageAnnotations, type AnnotationRenderContext } from "./pdf-annotations";
import { pageDisplaySize, totalPageRotation } from "./page-mapping";
import { rebuildPageOrder, type PagePlanItem } from "./page-tree";

/** Source PDF bytes referenced by pages (the main document or an inserted PDF). */
export interface ExportSource {
  bytes: Uint8Array;
  name: string;
  password?: string;
}

/** A page that contains secure redactions, already rasterized (in display orientation) on the main thread. */
export interface RedactionRaster {
  pageId: string;
  jpeg: Uint8Array;
  /** Display size of the page in points. */
  widthPts: number;
  heightPts: number;
}

export interface ExportJob {
  main: ExportSource;
  /** Additional source PDFs keyed by sourceId ("main" is passed separately). */
  sources: Record<string, ExportSource>;
  /** Pages to export, in final order (already filtered if the user exports a selection). */
  pages: EditorPage[];
  /** All annotations (only those whose pageId matches an exported page are drawn). */
  annotations: Annotation[];
  /** Rasterized pages for secure redaction pages. */
  redactions: RedactionRaster[];
  interFonts?: Partial<InterFontSet>;
  encrypt?: EncryptSettings;
  /** Optional metadata overrides applied before saving. */
  metadata?: {
    title?: string;
    author?: string;
    subject?: string;
    keywords?: string[];
    creator?: string;
    producer?: string;
  };
  useObjectStreams?: boolean;
}

export interface ExportResult {
  bytes: Uint8Array;
  warnings: string[];
  redactedPageCount: number;
}

type ProgressFn = (progress: number, stage?: string) => void;

/** Loads a PDF with pdf-lib, decrypting with `password` when provided. */
export async function loadPdfLibDocument(bytes: Uint8Array, password?: string): Promise<PDFDocument> {
  const options: Record<string, unknown> = { updateMetadata: false };
  if (password !== undefined && password !== "") options.password = password;
  const doc = await PDFDocument.load(bytes, options);
  if (password !== undefined && password !== "") {
    // Decrypted documents can still carry the old (now invalid) cross-reference stream
    // object, which references the encryption dictionary. Remove such leftovers.
    for (const [ref, object] of [...doc.context.enumerateIndirectObjects()]) {
      if (object instanceof PDFInvalidObject) doc.context.delete(ref);
    }
  }
  return doc;
}

/** Embeds a data-URL image as PNG or JPEG. Throws for unsupported payloads. */
async function embedDataUrlImage(doc: PDFDocument, dataUrl: string): Promise<PDFImage> {
  const { bytes, mime } = dataUrlToBytes(dataUrl);
  const type = (mime || "").toLowerCase();
  if (type.includes("png")) return doc.embedPng(bytes);
  if (type.includes("jpeg") || type.includes("jpg")) {
    try {
      return await doc.embedJpg(bytes);
    } catch {
      return doc.embedPng(bytes);
    }
  }
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return doc.embedPng(bytes);
  }
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return doc.embedJpg(bytes);
  }
  throw new Error("Unsupported image format");
}

interface PlannedPage {
  editorPage: EditorPage;
  plan: PagePlanItem;
  rotationTotal: 0 | 90 | 180 | 270;
  geo: ExportPageGeometry;
  redacted: boolean;
}

/**
 * Builds the final PDF for an editor export job. Runs inside a Web Worker in the browser.
 *
 * The main document is edited in place so document-level data (outlines, form dictionaries,
 * metadata, existing annotations) is preserved. Pages are reordered through the page tree,
 * unused pages are removed and pages from other PDFs are copied in. Annotations are then
 * drawn onto the target pages with pdf-lib.
 */
export async function buildExportPdf(job: ExportJob, onProgress?: ProgressFn): Promise<ExportResult> {
  const warnings: string[] = [];
  const report = (p: number, stage?: string) => onProgress?.(Math.max(0, Math.min(1, p)), stage);

  if (job.pages.length === 0) throw new Error("No pages selected for export.");

  report(0.05, "Opening document");
  const mainDoc = await loadPdfLibDocument(job.main.bytes, job.main.password);

  const sourceDocs = new Map<string, PDFDocument>([["main", mainDoc]]);
  const getSourceDoc = async (sourceId: string): Promise<PDFDocument> => {
    const cached = sourceDocs.get(sourceId);
    if (cached) return cached;
    const source = job.sources[sourceId];
    if (!source) throw new Error("An inserted PDF is missing from the export request.");
    const doc = await loadPdfLibDocument(source.bytes, source.password);
    sourceDocs.set(sourceId, doc);
    return doc;
  };

  report(0.1, "Preparing pages");
  const originalMainPages = mainDoc.getPages();
  const mainPageCount = originalMainPages.length;
  const redactionByPageId = new Map(job.redactions.map((r) => [r.pageId, r]));
  const reusedMain = new Set<number>();

  const planned: PlannedPage[] = [];
  for (const page of job.pages) {
    const rotationTotal = totalPageRotation(page);
    const display = pageDisplaySize(page);
    const raster = redactionByPageId.get(page.id);

    if (raster) {
      planned.push({
        editorPage: page,
        plan: { kind: "blank", size: [display.width, display.height] },
        rotationTotal: 0,
        redacted: true,
        geo: {
          rotation: 0,
          cropBox: [0, 0, display.width, display.height],
          displayWidth: display.width,
          displayHeight: display.height,
        },
      });
      continue;
    }

    const geo: ExportPageGeometry = {
      rotation: rotationTotal,
      cropBox: [page.cropBox[0], page.cropBox[1], page.cropBox[2], page.cropBox[3]],
      displayWidth: display.width,
      displayHeight: display.height,
    };

    if (page.sourceId === "blank") {
      planned.push({
        editorPage: page,
        plan: { kind: "blank", size: [page.width, page.height] },
        rotationTotal,
        redacted: false,
        geo,
      });
    } else if (page.sourceId === "main") {
      if (page.sourceIndex < 0 || page.sourceIndex >= mainPageCount) {
        throw new Error("A page refers to a missing page in the original document.");
      }
      if (!reusedMain.has(page.sourceIndex)) {
        reusedMain.add(page.sourceIndex);
        planned.push({
          editorPage: page,
          plan: { kind: "existing", page: originalMainPages[page.sourceIndex] },
          rotationTotal,
          redacted: false,
          geo,
        });
      } else {
        planned.push({
          editorPage: page,
          plan: { kind: "copy", from: mainDoc, index: page.sourceIndex },
          rotationTotal,
          redacted: false,
          geo,
        });
      }
    } else {
      const srcDoc = await getSourceDoc(page.sourceId);
      planned.push({
        editorPage: page,
        plan: { kind: "copy", from: srcDoc, index: page.sourceIndex },
        rotationTotal,
        redacted: false,
        geo,
      });
    }
  }

  report(0.18, "Arranging pages");
  const pages = await rebuildPageOrder(
    mainDoc,
    planned.map((p) => p.plan),
  );

  // Rasterized redaction pages are blank pages we just created, in plan order.
  report(0.25, "Embedding edits");
  const fonts = new FontBook(mainDoc, job.interFonts);
  const annotationsByPage = new Map<string, Annotation[]>();
  for (const ann of job.annotations) {
    const list = annotationsByPage.get(ann.pageId);
    if (list) list.push(ann);
    else annotationsByPage.set(ann.pageId, [ann]);
  }
  const imageCache = new Map<string, PDFImage>();

  for (let i = 0; i < planned.length; i += 1) {
    const item = planned[i];
    const page = pages[i];

    if (item.redacted) {
      const raster = redactionByPageId.get(item.editorPage.id);
      if (!raster) throw new Error("Redaction data is missing for a page.");
      const image = await mainDoc.embedJpg(raster.jpeg);
      page.drawImage(image, { x: 0, y: 0, width: raster.widthPts, height: raster.heightPts });
      page.setRotation(degrees(0));
    } else {
      page.setRotation(degrees(item.rotationTotal));
    }

    const pageAnnotations = annotationsByPage.get(item.editorPage.id);
    if (!pageAnnotations || pageAnnotations.length === 0) continue;

    const ctx: AnnotationRenderContext = {
      doc: mainDoc,
      page,
      geo: item.geo,
      fonts,
      warnings,
      getImage: async (ann: ImageAnnotation | SignatureAnnotation) => {
        const cached = imageCache.get(ann.id);
        if (cached) return cached;
        const image = await embedDataUrlImage(mainDoc, ann.src);
        imageCache.set(ann.id, image);
        return image;
      },
    };
    await drawPageAnnotations(ctx, pageAnnotations);
    report(0.25 + (0.6 * (i + 1)) / planned.length, "Embedding edits");
  }

  if (job.metadata) {
    const m = job.metadata;
    if (m.title !== undefined) mainDoc.setTitle(m.title);
    if (m.author !== undefined) mainDoc.setAuthor(m.author);
    if (m.subject !== undefined) mainDoc.setSubject(m.subject);
    if (m.keywords !== undefined) mainDoc.setKeywords(m.keywords);
    if (m.creator !== undefined) mainDoc.setCreator(m.creator);
    if (m.producer !== undefined) mainDoc.setProducer(m.producer);
  }

  if (job.encrypt && job.encrypt.userPassword) {
    mainDoc.encrypt({
      userPassword: job.encrypt.userPassword,
      ownerPassword: job.encrypt.ownerPassword || job.encrypt.userPassword,
      algorithm: job.encrypt.algorithm ?? "AES-256",
      permissions: job.encrypt.permissions,
    });
  }

  report(0.9, "Writing PDF");
  const bytes = await mainDoc.save({ useObjectStreams: job.useObjectStreams !== false });
  report(1, "Done");

  return {
    bytes,
    warnings,
    redactedPageCount: planned.filter((p) => p.redacted).length,
  };
}

export type { PDFPage };
