import type { EditorPage, RotationQuarter } from "@/types/editor";
import { ACCEPTED_PDF_EXTENSIONS, MAX_FILE_SIZE_BYTES, MAX_FILE_SIZE_MB } from "@/lib/config";
import { normalizeQuarter } from "./page-mapping";
import { PdfAppError, describePdfError } from "./errors";
import { ensurePdfWorker, pdfjs, type PDFDocumentProxy } from "./pdfjs";

/** Basic page geometry read from PDF.js. */
export interface LoadedPageInfo {
  index: number;
  width: number;
  height: number;
  baseRotation: RotationQuarter;
  cropBox: [number, number, number, number];
}

/** Checks the `%PDF-` signature within the first kilobyte (the spec allows leading junk). */
export function hasPdfSignature(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 1024);
  for (let i = 0; i + 4 < limit; i += 1) {
    if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46) {
      return true; // "%PDF"
    }
  }
  return false;
}

/** Validates an uploaded PDF file: extension/type, emptiness, size limit and signature. */
export async function validatePdfFile(file: File): Promise<Uint8Array> {
  const name = (file.name || "").toLowerCase();
  const looksLikePdf = file.type === "application/pdf" || ACCEPTED_PDF_EXTENSIONS.some((ext) => name.endsWith(ext));
  if (!looksLikePdf) {
    throw new PdfAppError("INVALID_TYPE", "That file is not a PDF. Please choose a file ending in .pdf.");
  }
  if (file.size === 0) {
    throw new PdfAppError("EMPTY_FILE", "This file is empty (0 bytes). Please choose a different PDF.");
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new PdfAppError(
      "TOO_LARGE",
      `This PDF is too large. The maximum supported size is ${MAX_FILE_SIZE_MB} MB.`,
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!hasPdfSignature(bytes)) {
    throw new PdfAppError(
      "CORRUPT_PDF",
      "This file is not a valid PDF (the PDF header is missing) or it is corrupted.",
    );
  }
  return bytes;
}

/** Validates raw bytes (used for inserted PDFs as well). */
export function validatePdfBytes(bytes: Uint8Array, label = "file"): void {
  if (bytes.byteLength === 0) throw new PdfAppError("EMPTY_FILE", `The ${label} is empty.`);
  if (!hasPdfSignature(bytes)) {
    throw new PdfAppError("CORRUPT_PDF", `The ${label} is not a valid PDF or it is corrupted.`);
  }
}

export interface LoadedPdfDocument {
  doc: PDFDocumentProxy;
  numPages: number;
  pages: LoadedPageInfo[];
  /** Destroys the underlying PDF.js loading task and releases its worker resources. */
  destroy: () => Promise<void>;
}

/**
 * Opens PDF bytes with PDF.js (in a Web Worker). When the PDF is encrypted and no or a wrong
 * password is given, a PdfAppError with code PASSWORD_REQUIRED / WRONG_PASSWORD is thrown.
 */
export async function openPdfWithPassword(bytes: Uint8Array, password?: string): Promise<LoadedPdfDocument> {
  ensurePdfWorker();
  // PDF.js takes ownership of (detaches) the buffer it receives; always hand it a copy.
  const data = bytes.slice();
  const params: NonNullable<Parameters<typeof pdfjs.getDocument>[0]> = {
    data,
    useSystemFonts: true,
  };
  if (password !== undefined && password !== "") params.password = password;
  let task: ReturnType<typeof pdfjs.getDocument> | null = null;
  try {
    const loadingTask = pdfjs.getDocument(params);
    task = loadingTask;
    const doc = await loadingTask.promise;
    const destroy = () => loadingTask.destroy().catch(() => undefined);
    try {
      const pages = await readPageInfos(doc);
      return { doc, numPages: doc.numPages, pages, destroy };
    } catch (error) {
      void destroy();
      throw error;
    }
  } catch (error) {
    if (task) void task.destroy().catch(() => undefined);
    const raw = error as { name?: string; code?: number; message?: string };
    if (raw?.name === "PasswordException") {
      const code = typeof raw.code === "number" ? raw.code : 0;
      // PasswordResponses: 1 = NEED_PASSWORD, 2 = INCORRECT_PASSWORD
      if (code === 2) throw new PdfAppError("WRONG_PASSWORD", "Incorrect password. Please try again.");
      throw new PdfAppError("PASSWORD_REQUIRED", "This PDF is password-protected. Enter its password to open it.");
    }
    const info = describePdfError(error);
    // Normalize PDF.js specific errors to our codes.
    if (raw?.name === "InvalidPDFException" || raw?.name === "FormatError" || /Invalid PDF structure/i.test(raw?.message ?? "")) {
      throw new PdfAppError("CORRUPT_PDF", "This PDF appears to be corrupted and could not be opened.");
    }
    throw new PdfAppError(info.code, info.message);
  }
}

/** Reads page sizes, crop boxes and rotations from a loaded PDF.js document. */
export async function readPageInfos(doc: PDFDocumentProxy): Promise<LoadedPageInfo[]> {
  const infos: LoadedPageInfo[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const view = page.view; // [x0, y0, x1, y1] crop box in PDF user space
    const cropW = Math.max(1, view[2] - view[0]);
    const cropH = Math.max(1, view[3] - view[1]);
    const viewport = page.getViewport({ scale: 1, rotation: 0 });
    infos.push({
      index: i - 1,
      width: viewport.width || cropW,
      height: viewport.height || cropH,
      baseRotation: normalizeQuarter(page.rotate || 0),
      cropBox: [view[0], view[1], cropW, cropH],
    });
    page.cleanup();
  }
  return infos;
}

/** Builds editor page entries for a loaded source PDF. */
export function editorPagesFromInfos(
  infos: LoadedPageInfo[],
  sourceId: string,
  makeId: (index: number) => string,
): EditorPage[] {
  return infos.map((info) => ({
    id: makeId(info.index),
    sourceId,
    sourceIndex: info.index,
    rotation: 0,
    width: info.width,
    height: info.height,
    baseRotation: info.baseRotation,
    cropBox: info.cropBox,
  }));
}

export { ensurePdfWorker };
