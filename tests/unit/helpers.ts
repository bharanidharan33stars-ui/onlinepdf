import { PDFDocument, StandardFonts, degrees, rgb } from "@cantoo/pdf-lib";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import zlib from "node:zlib";
import type { InterFontSet } from "@/lib/pdf/fonts";
import { INTER_FONT_FILES, type FontVariant } from "@/lib/pdf/fonts";
import type { EditorPage, RotationQuarter } from "@/types/editor";

const ROOT = join(__dirname, "..", "..");

/** Creates a multi-page PDF where each page has a unique size and extractable text. */
export async function makeSamplePdf(
  pageCount = 3,
  options: { rotations?: Record<number, number>; label?: string; cropBox?: Record<number, [number, number, number, number]> } = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${options.label ?? "Sample"} PDF`);
  doc.setAuthor("Unit Test");
  doc.setSubject("Generated for testing");
  doc.setKeywords(["test", "pdf"]);
  doc.setCreator("vitest");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.addPage([300 + i * 40, 420 + i * 30]);
    page.drawText(`SOURCE PAGE ${i + 1}`, { x: 24, y: 60, size: 14, font, color: rgb(0, 0, 0) });
    page.drawText(`${options.label ?? "Sample"} body text on page ${i + 1}.`, {
      x: 24,
      y: 100,
      size: 10,
      font,
    });
    if (options.rotations?.[i]) page.setRotation(degrees(options.rotations[i]));
    const crop = options.cropBox?.[i];
    if (crop) page.setCropBox(crop[0], crop[1], crop[2], crop[3]);
  }
  return doc.save({ useObjectStreams: true });
}

export function loadInterFontsNode(): InterFontSet {
  const set = {} as InterFontSet;
  for (const [variant, file] of Object.entries(INTER_FONT_FILES) as [FontVariant, string][]) {
    set[variant] = new Uint8Array(readFileSync(join(ROOT, "public", "fonts", file)));
  }
  return set;
}

export const TINY_JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==";

export function tinyJpegBytes(): Uint8Array {
  return new Uint8Array(Buffer.from(TINY_JPEG_BASE64, "base64"));
}

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Builds a valid RGBA PNG of arbitrary size without native dependencies. */
export function makePng(width: number, height: number, rgba: [number, number, number, number] = [220, 38, 38, 255]): Uint8Array {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    for (let x = 0; x < width; x += 1) {
      const o = y * stride + 1 + x * 4;
      raw[o] = (rgba[0] + x * 3) % 256;
      raw[o + 1] = (rgba[1] + y * 5) % 256;
      raw[o + 2] = rgba[2];
      raw[o + 3] = rgba[3];
    }
  }
  const idat = zlib.deflateSync(raw);
  return new Uint8Array(
    Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]),
  );
}

export function pngDataUrl(width = 40, height = 20): string {
  return `data:image/png;base64,${Buffer.from(makePng(width, height)).toString("base64")}`;
}

export function jpegDataUrl(): string {
  return `data:image/jpeg;base64,${TINY_JPEG_BASE64}`;
}

export interface TextItem {
  str: string;
  x: number;
  y: number;
}

/** Extracts text items per page with PDF.js (used to verify exported documents). */
export async function extractPdfText(bytes: Uint8Array): Promise<{ text: string; pageCount: number; pages: string[] }> {
  const pdfjs = await import("pdfjs-dist");
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  const pdf = await task.promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    pages.push(
      content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
    );
  }
  await task.destroy();
  return { text: pages.join("\n"), pageCount: pdf.numPages, pages };
}

/** Builds editor pages from a PDF using pdf-lib (mirrors what the editor does with PDF.js). */
export async function editorPagesFromPdf(bytes: Uint8Array, sourceId = "main"): Promise<EditorPage[]> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return doc.getPages().map((page, index) => {
    const rotation = (((page.getRotation().angle % 360) + 360) % 360) as RotationQuarter;
    const crop = page.getCropBox();
    return {
      id: `p${index + 1}`,
      sourceId,
      sourceIndex: index,
      rotation: 0,
      width: crop.width,
      height: crop.height,
      baseRotation: rotation,
      cropBox: [crop.x, crop.y, crop.width, crop.height],
    };
  });
}
