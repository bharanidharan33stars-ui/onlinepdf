import {
  EncryptedPDFError,
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFPage,
  StandardFonts,
  degrees,
  rgb,
  type Color,
} from "@cantoo/pdf-lib";
import type {
  EncryptSettings,
  ExportPageGeometry,
  ImageInput,
  ImagesToPdfSettings,
  MetadataFields,
  PageNumberSettings,
  SplitOutput,
  SplitRange,
  WatermarkSettings,
} from "@/types/pdf";
import { displayToPdf, hexToRgb, rotateVectorCW } from "./page-mapping";
import { FontBook, type InterFontSet } from "./fonts";
import { loadPdfLibDocument } from "./export-core";
import { rebuildPageOrder } from "./page-tree";

function color(hex: string): Color {
  const { r, g, b } = hexToRgb(hex);
  return rgb(r, g, b);
}

function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export async function savePdf(doc: PDFDocument): Promise<Uint8Array> {
  return doc.save({ useObjectStreams: true });
}

/* -------------------------------------------------------------------------- */
/*  Page management                                                           */
/* -------------------------------------------------------------------------- */

/** Rotates the selected pages (0-based indices) clockwise by `delta` degrees. */
export async function rotatePdfPages(
  bytes: Uint8Array,
  options: { password?: string; delta: number; pageIndices?: number[] },
): Promise<Uint8Array> {
  const doc = await loadPdfLibDocument(bytes, options.password);
  const pages = doc.getPages();
  const selected = new Set(
    options.pageIndices && options.pageIndices.length > 0 ? options.pageIndices : pages.map((_, i) => i),
  );
  pages.forEach((page, index) => {
    if (!selected.has(index)) return;
    page.setRotation(degrees(normalizeAngle(page.getRotation().angle + options.delta)));
  });
  return savePdf(doc);
}

/** Deletes the given 0-based pages. At least one page must remain. */
export async function deletePdfPages(
  bytes: Uint8Array,
  options: { password?: string; pageIndices: number[] },
): Promise<Uint8Array> {
  const doc = await loadPdfLibDocument(bytes, options.password);
  const count = doc.getPageCount();
  const toDelete = new Set(options.pageIndices.filter((i) => i >= 0 && i < count));
  if (toDelete.size === 0) throw new Error("Select at least one page to delete.");
  if (toDelete.size >= count) throw new Error("You cannot delete every page. At least one page must remain.");
  for (let i = count - 1; i >= 0; i -= 1) {
    if (toDelete.has(i)) doc.removePage(i);
  }
  return savePdf(doc);
}

/**
 * Rearranges / duplicates / deletes pages. `order` lists 0-based source indices in the
 * desired output order; entries may repeat (duplicate) and pages may be omitted (delete).
 */
export async function organizePdfPages(
  bytes: Uint8Array,
  options: { password?: string; order: number[] },
): Promise<Uint8Array> {
  const doc = await loadPdfLibDocument(bytes, options.password);
  const count = doc.getPageCount();
  if (options.order.length === 0) throw new Error("The document needs at least one page.");
  for (const idx of options.order) {
    if (idx < 0 || idx >= count) throw new Error("Page order contains an invalid page index.");
  }
  if (options.order.length > 10_000) throw new Error("Too many output pages.");
  await rebuildPageOrder(
    doc,
    options.order.map((index) => ({ kind: "copy" as const, from: doc, index })),
  );
  return savePdf(doc);
}

export async function reversePdfPages(bytes: Uint8Array, options: { password?: string } = {}): Promise<Uint8Array> {
  const doc = await loadPdfLibDocument(bytes, options.password);
  const count = doc.getPageCount();
  const order = Array.from({ length: count }, (_, i) => count - 1 - i);
  return organizePdfPages(bytes, { password: options.password, order });
}

/** Extracts the selected 0-based pages (in the given order) into a new PDF. */
export async function extractPdfPages(
  bytes: Uint8Array,
  options: { password?: string; pageIndices: number[] },
): Promise<Uint8Array> {
  const doc = await loadPdfLibDocument(bytes, options.password);
  const count = doc.getPageCount();
  const indices = options.pageIndices.filter((i) => i >= 0 && i < count);
  if (indices.length === 0) throw new Error("Select at least one page to extract.");
  const out = await PDFDocument.create();
  const copied = await out.copyPages(doc, indices);
  copied.forEach((page) => out.addPage(page));
  out.setCreator("PDFCraft");
  out.setProducer("PDFCraft (pdf-lib)");
  out.setCreationDate(new Date());
  out.setModificationDate(new Date());
  return savePdf(out);
}

/** Merges several PDFs in order. */
export async function mergePdfs(
  files: { name: string; bytes: Uint8Array; password?: string }[],
): Promise<Uint8Array> {
  if (files.length < 2) throw new Error("Select at least two PDF files to merge.");
  const out = await PDFDocument.create();
  let totalPages = 0;
  for (const file of files) {
    const src = await loadPdfLibDocument(file.bytes, file.password);
    totalPages += src.getPageCount();
    if (totalPages > 10_000) throw new Error("The merged document would exceed 10,000 pages.");
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((page) => out.addPage(page));
  }
  out.setCreator("PDFCraft");
  out.setProducer("PDFCraft (pdf-lib)");
  out.setCreationDate(new Date());
  out.setModificationDate(new Date());
  return savePdf(out);
}

/** Splits a PDF into several documents, one per 1-based inclusive range. */
export async function splitPdf(
  bytes: Uint8Array,
  options: { password?: string; ranges: SplitRange[]; baseName: string },
): Promise<SplitOutput[]> {
  const doc = await loadPdfLibDocument(bytes, options.password);
  const count = doc.getPageCount();
  if (options.ranges.length === 0) throw new Error("Add at least one page range.");
  const outputs: SplitOutput[] = [];
  for (const range of options.ranges) {
    const from = Math.max(1, Math.min(range.from, range.to));
    const to = Math.min(count, Math.max(range.from, range.to));
    if (from > count || to < 1 || from > to) continue;
    const indices = Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(doc, indices);
    copied.forEach((page) => out.addPage(page));
    out.setCreator("PDFCraft");
    out.setProducer("PDFCraft (pdf-lib)");
    out.setCreationDate(new Date());
    out.setModificationDate(new Date());
    const suffix = options.ranges.length > 1 ? `pages-${from}-${to}` : range.label || `pages-${from}-${to}`;
    outputs.push({
      name: `${options.baseName}-${suffix}.pdf`,
      bytes: await savePdf(out),
      pageCount: indices.length,
    });
  }
  if (outputs.length === 0) throw new Error("The page ranges do not match any page in the document.");
  return outputs;
}

/* -------------------------------------------------------------------------- */
/*  Page geometry helpers                                                     */
/* -------------------------------------------------------------------------- */

/** Display geometry of a pdf-lib page (crop box + rotation). */
export function pdfLibPageGeometry(page: PDFPage): ExportPageGeometry {
  const rotation = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  const crop = page.getCropBox();
  const displayWidth = rotation % 180 === 0 ? crop.width : crop.height;
  const displayHeight = rotation % 180 === 0 ? crop.height : crop.width;
  return {
    rotation,
    cropBox: [crop.x, crop.y, crop.width, crop.height],
    displayWidth,
    displayHeight,
  };
}

/**
 * Draws text on a page using display-space coordinates (top-left origin, upright on the
 * rotated page). `anchor` is the baseline start of the text in display space.
 */
function drawUprightText(
  page: PDFPage,
  geo: ExportPageGeometry,
  text: string,
  anchorDisplay: { x: number; y: number },
  options: { font: PDFFont; size: number; color: Color; opacity: number; clockwiseRotation?: number },
): void {
  const clockwise = options.clockwiseRotation ?? 0;
  const pdfAnchor = displayToPdf(geo, anchorDisplay.x, anchorDisplay.y);
  page.drawText(text, {
    x: pdfAnchor.x,
    y: pdfAnchor.y,
    size: options.size,
    font: options.font,
    color: options.color,
    opacity: options.opacity,
    rotate: degrees(geo.rotation - clockwise),
  });
}

/* -------------------------------------------------------------------------- */
/*  Watermark                                                                 */
/* -------------------------------------------------------------------------- */

export async function addWatermark(
  bytes: Uint8Array,
  settings: WatermarkSettings,
  options: { password?: string; interFonts?: Partial<InterFontSet> } = {},
): Promise<Uint8Array> {
  const text = settings.text.trim();
  if (!text) throw new Error("Enter watermark text.");
  const doc = await loadPdfLibDocument(bytes, options.password);
  const fonts = new FontBook(doc, options.interFonts);
  const font = await fonts.getTextFont("inter", settings.bold, false, text);
  const fontSize = Math.max(4, Math.min(400, settings.fontSize));
  const opacity = Math.max(0.02, Math.min(1, settings.opacity));
  const fill = color(settings.color);
  const clockwise = settings.rotation; // degrees clockwise on screen
  const pages = doc.getPages();
  const selected = new Set(
    settings.pages === "all" ? pages.map((_, i) => i) : settings.pages.map((p) => p - 1),
  );
  const textWidth = font.widthOfTextAtSize(text, fontSize);

  pages.forEach((page, index) => {
    if (!selected.has(index)) return;
    const geo = pdfLibPageGeometry(page);
    const cx = geo.displayWidth * Math.max(0, Math.min(1, settings.x));
    const cy = geo.displayHeight * Math.max(0, Math.min(1, settings.y));

    const place = (centerX: number, centerY: number) => {
      // Baseline start relative to the visual center of the text, rotated clockwise.
      const rel = rotateVectorCW(-textWidth / 2, fontSize * 0.35, clockwise);
      drawUprightText(page, geo, text, { x: centerX + rel.x, y: centerY + rel.y }, {
        font,
        size: fontSize,
        color: fill,
        opacity,
        clockwiseRotation: clockwise,
      });
    };

    if (!settings.tile) {
      place(cx, cy);
      return;
    }
    const stepX = textWidth + fontSize * 2;
    const stepY = fontSize * 3.2;
    const diagonal = Math.hypot(geo.displayWidth, geo.displayHeight);
    let count = 0;
    for (let y = -stepY; y <= geo.displayHeight + stepY && count < 160; y += stepY) {
      for (let x = -stepX; x <= geo.displayWidth + stepX && count < 160; x += stepX) {
        if (Math.abs(x) > diagonal + stepX) continue;
        place(x, y);
        count += 1;
      }
    }
  });

  return savePdf(doc);
}

/* -------------------------------------------------------------------------- */
/*  Page numbers                                                              */
/* -------------------------------------------------------------------------- */

export function formatPageNumberLabel(settings: PageNumberSettings, n: number, total: number): string {
  const label = settings.customText.trim() || "Page";
  switch (settings.format) {
    case "n-of-total":
      return `${n} / ${total}`;
    case "page-n":
      return `${label} ${n}`;
    case "page-n-of-total":
      return `${label} ${n} of ${total}`;
    default:
      return `${n}`;
  }
}

export async function addPageNumbers(
  bytes: Uint8Array,
  settings: PageNumberSettings,
  options: { password?: string; interFonts?: Partial<InterFontSet> } = {},
): Promise<Uint8Array> {
  const doc = await loadPdfLibDocument(bytes, options.password);
  const pages = doc.getPages();
  const fonts = new FontBook(doc, options.interFonts);
  const fontSize = Math.max(5, Math.min(96, settings.fontSize));
  const opacity = Math.max(0.05, Math.min(1, settings.opacity));
  const fill = color(settings.color);
  const margin = Math.max(4, settings.margin);
  const selected =
    settings.pages === "all"
      ? pages.map((_, i) => i)
      : [...new Set(settings.pages.map((p) => p - 1))].filter((i) => i >= 0 && i < pages.length).sort((a, b) => a - b);
  if (selected.length === 0) throw new Error("Select at least one page for page numbers.");

  const startNumber = Math.max(0, Math.floor(settings.startNumber));
  const total = startNumber + selected.length - 1;

  // Font may need async embedding, so resolve it once before drawing.
  const firstLabel = formatPageNumberLabel(settings, startNumber, total);
  const font = await fonts.getTextFont("inter", false, false, firstLabel);

  selected.forEach((pageIndex, order) => {
    const page = pages[pageIndex];
    const geo = pdfLibPageGeometry(page);
    const n = startNumber + order;
    const text = formatPageNumberLabel(settings, n, total);
    const textWidth = font.widthOfTextAtSize(text, fontSize);
    const W = geo.displayWidth;
    const H = geo.displayHeight;
    let x = (W - textWidth) / 2;
    let baseline = H - margin;
    switch (settings.position) {
      case "bottom-left":
        x = margin;
        baseline = H - margin;
        break;
      case "bottom-right":
        x = W - margin - textWidth;
        baseline = H - margin;
        break;
      case "top-left":
        x = margin;
        baseline = margin + fontSize * 0.85;
        break;
      case "top-center":
        x = (W - textWidth) / 2;
        baseline = margin + fontSize * 0.85;
        break;
      case "top-right":
        x = W - margin - textWidth;
        baseline = margin + fontSize * 0.85;
        break;
      default:
        x = (W - textWidth) / 2;
        baseline = H - margin;
    }
    drawUprightText(page, geo, text, { x, y: baseline }, { font, size: fontSize, color: fill, opacity });
  });

  return savePdf(doc);
}

/* -------------------------------------------------------------------------- */
/*  Images -> PDF                                                             */
/* -------------------------------------------------------------------------- */

const PAGE_SIZES = {
  a4: [595.28, 841.89] as [number, number],
  letter: [612, 792] as [number, number],
};

export async function imagesToPdf(images: ImageInput[], settings: ImagesToPdfSettings): Promise<Uint8Array> {
  if (images.length === 0) throw new Error("Add at least one PNG or JPEG image.");
  const doc = await PDFDocument.create();
  doc.setCreator("PDFCraft");
  doc.setProducer("PDFCraft (pdf-lib)");
  doc.setCreationDate(new Date());
  doc.setModificationDate(new Date());
  const margin = Math.max(0, settings.margin);

  for (const input of images) {
    let image: PDFImage;
    try {
      image = input.mime === "image/png" ? await doc.embedPng(input.bytes) : await doc.embedJpg(input.bytes);
    } catch {
      throw new Error(`Could not read image "${input.name}". Use a valid PNG or JPEG file.`);
    }
    const imgW = image.width;
    const imgH = image.height;
    const aspect = imgW / imgH;

    if (settings.pageSize === "fit") {
      // Page size follows the image, scaled so the longest side is at most A4's long side.
      const maxSide = PAGE_SIZES.a4[1];
      const scale = Math.min(1, maxSide / Math.max(imgW, imgH));
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const pageW = drawW + margin * 2;
      const pageH = drawH + margin * 2;
      const page = doc.addPage([pageW, pageH]);
      page.drawImage(image, { x: margin, y: margin, width: drawW, height: drawH });
      continue;
    }

    let [pw, ph] = PAGE_SIZES[settings.pageSize];
    const landscape = settings.orientation === "landscape" || (settings.orientation === "auto" && aspect > 1);
    if (landscape) [pw, ph] = [ph, pw];
    const page = doc.addPage([pw, ph]);
    const availW = Math.max(1, pw - margin * 2);
    const availH = Math.max(1, ph - margin * 2);
    const scale = Math.min(availW / imgW, availH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    page.drawImage(image, {
      x: (pw - drawW) / 2,
      y: (ph - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return savePdf(doc);
}

/* -------------------------------------------------------------------------- */
/*  Security                                                                  */
/* -------------------------------------------------------------------------- */

export const DEFAULT_PERMISSIONS = {
  printing: true,
  modifying: true,
  copying: true,
  annotating: true,
  fillingForms: true,
  contentAccessibility: true,
  documentAssembly: true,
};

/** Whether the crypto API required for AES encryption is available. */
export function canEncrypt(): boolean {
  return typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function";
}

export async function protectPdf(
  bytes: Uint8Array,
  options: { password?: string; settings: EncryptSettings },
): Promise<Uint8Array> {
  if (!canEncrypt()) throw new Error("This browser does not provide the Web Crypto API required for encryption.");
  const { settings } = options;
  if (!settings.userPassword) throw new Error("Enter a password to protect the PDF.");
  const doc = await loadPdfLibDocument(bytes, options.password);
  doc.encrypt({
    userPassword: settings.userPassword,
    ownerPassword: settings.ownerPassword || settings.userPassword,
    algorithm: settings.algorithm ?? "AES-256",
    permissions: settings.permissions,
  });
  return savePdf(doc);
}

export type UnlockResult =
  | { status: "unlocked"; bytes: Uint8Array }
  | { status: "not-encrypted" }
  | { status: "password-required"; message: string };

/**
 * Removes password protection / encryption from a PDF when the supplied password is valid.
 * Works offline with pdf-lib's decryption implementation (AES-256/128, RC4-128/40).
 */
export async function unlockPdf(bytes: Uint8Array, password: string): Promise<UnlockResult> {
  // 1. Is the document encrypted at all?
  try {
    await PDFDocument.load(bytes, { updateMetadata: false });
    return { status: "not-encrypted" };
  } catch (error) {
    if (!(error instanceof EncryptedPDFError)) throw error;
  }
  if (!password) {
    return { status: "password-required", message: "This PDF is encrypted. Enter its password to unlock it." };
  }
  // 2. Decrypt with the supplied password (user or owner password).
  const doc = await loadPdfLibDocument(bytes, password);
  const out = await doc.save({ useObjectStreams: true });
  // 3. Sanity check: the result must open without a password.
  try {
    const check = await PDFDocument.load(out, { updateMetadata: false });
    if (check.getPageCount() < 1) throw new Error("Empty document");
  } catch {
    throw new Error("Unlocking failed: the password was accepted but the decrypted file could not be verified.");
  }
  return { status: "unlocked", bytes: out };
}

/* -------------------------------------------------------------------------- */
/*  Metadata                                                                  */
/* -------------------------------------------------------------------------- */

export const EMPTY_METADATA: MetadataFields = {
  title: "",
  author: "",
  subject: "",
  keywords: "",
  creator: "",
  producer: "",
  creationDate: "",
  modificationDate: "",
};

export function toDateTimeLocal(date: Date | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  // datetime-local has no timezone: render in UTC so the round trip stays stable.
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

export async function readMetadata(bytes: Uint8Array, password?: string): Promise<MetadataFields> {
  const doc = await loadPdfLibDocument(bytes, password);
  return {
    title: doc.getTitle() ?? "",
    author: doc.getAuthor() ?? "",
    subject: doc.getSubject() ?? "",
    // pdf-lib stores keywords space-separated; present them comma-separated for editing.
    keywords: (doc.getKeywords() ?? "")
      .toString()
      .split(/\s+/)
      .filter(Boolean)
      .join(", "),
    creator: doc.getCreator() ?? "",
    producer: doc.getProducer() ?? "",
    creationDate: toDateTimeLocal(doc.getCreationDate()),
    modificationDate: toDateTimeLocal(doc.getModificationDate()),
  };
}

/** Parses a `datetime-local` value as UTC so it round-trips exactly with `toDateTimeLocal`. */
function parseDateTimeInput(value: string): Date | undefined {
  if (!value) return undefined;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const date = new Date(hasZone ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function writeMetadata(
  bytes: Uint8Array,
  fields: MetadataFields,
  options: { password?: string } = {},
): Promise<Uint8Array> {
  const doc = await loadPdfLibDocument(bytes, options.password);
  doc.setTitle(fields.title.trim());
  doc.setAuthor(fields.author.trim());
  doc.setSubject(fields.subject.trim());
  doc.setKeywords(
    fields.keywords
      .split(/[,;]/)
      .map((k) => k.trim())
      .filter(Boolean),
  );
  doc.setCreator(fields.creator.trim());
  doc.setProducer(fields.producer.trim() || "PDFCraft (pdf-lib)");
  const creation = parseDateTimeInput(fields.creationDate);
  if (creation) doc.setCreationDate(creation);
  const modification = parseDateTimeInput(fields.modificationDate);
  if (modification) doc.setModificationDate(modification);
  return savePdf(doc);
}

export { StandardFonts };
