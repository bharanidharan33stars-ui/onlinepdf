import { PDFDict, PDFName, PDFRawStream, PDFRef } from "@cantoo/pdf-lib";
import type { CompressResult, CompressSettings } from "@/types/pdf";
import { loadPdfLibDocument } from "./export-core";

interface ImageTarget {
  ref: PDFRef;
  stream: PDFRawStream;
  dict: PDFDict;
}

interface RecompressedImage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/**
 * Decodes a JPEG XObject and re-encodes it at a lower quality / smaller size using
 * OffscreenCanvas. Returns null when the environment or the image cannot be processed.
 */
async function recompressJpeg(
  jpegBytes: Uint8Array,
  quality: number,
  maxDimension: number,
): Promise<RecompressedImage | null> {
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") return null;
  let bitmap: ImageBitmap | undefined;
  try {
    const copy = new Uint8Array(jpegBytes.byteLength);
    copy.set(jpegBytes);
    bitmap = await createImageBitmap(new Blob([copy], { type: "image/jpeg" }));
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { bytes, width, height };
  } catch {
    return null;
  } finally {
    bitmap?.close?.();
  }
}

/**
 * Attempts realistic, local optimizations:
 *  - always: rewrite with object streams, drop unreferenced duplicate objects, optionally strip metadata
 *  - strong: additionally downscale + re-encode DCTDecode (JPEG) image XObjects when that makes them smaller
 *
 * Results vary by document. Image-only or already-optimized PDFs may not shrink noticeably,
 * and lossy image recompression slightly reduces image quality. Text and vectors are never rasterized.
 */
export async function compressPdf(
  bytes: Uint8Array,
  settings: CompressSettings,
  options: { password?: string; onProgress?: (progress: number, stage?: string) => void } = {},
): Promise<CompressResult> {
  const originalSize = bytes.byteLength;
  const notes: string[] = [];
  const report = (p: number, stage?: string) => options.onProgress?.(Math.max(0, Math.min(1, p)), stage);

  report(0.05, "Opening document");
  const doc = await loadPdfLibDocument(bytes, options.password);

  let imagesRecompressed = 0;
  let imagesSkipped = 0;
  let imagesFound = 0;

  if (settings.removeMetadata) {
    doc.setTitle("");
    doc.setAuthor("");
    doc.setSubject("");
    doc.setKeywords([]);
    doc.setCreator("");
    notes.push("Document metadata (title, author, subject, keywords, creator) was cleared.");
  }

  if (settings.level === "strong") {
    const targets: ImageTarget[] = [];
    const seen = new Set<string>();
    for (const page of doc.getPages()) {
      const resources = page.node.Resources();
      const xObjects = resources?.lookupMaybe(PDFName.of("XObject"), PDFDict);
      if (!xObjects) continue;
      for (const [, ref] of xObjects.entries()) {
        if (!(ref instanceof PDFRef)) continue;
        if (seen.has(ref.tag)) continue;
        const obj = doc.context.lookup(ref);
        if (!(obj instanceof PDFRawStream)) continue;
        const dict = obj.dict;
        const subtype = dict.get(PDFName.of("Subtype"));
        if (!(subtype instanceof PDFName) || subtype.decodeText() !== "Image") continue;
        seen.add(ref.tag);
        imagesFound += 1;
        // Images with soft masks / stencil masks are left untouched to avoid visual corruption.
        if (dict.get(PDFName.of("SMask")) || dict.get(PDFName.of("Mask"))) {
          imagesSkipped += 1;
          continue;
        }
        const filter = dict.get(PDFName.of("Filter"));
        if (!(filter instanceof PDFName) || filter.decodeText() !== "DCTDecode") {
          imagesSkipped += 1;
          continue;
        }
        targets.push({ ref, stream: obj, dict });
      }
    }

    const canUseCanvas = typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined";
    if (targets.length > 0 && !canUseCanvas) {
      notes.push("This browser cannot re-encode images in the background; only structural optimization was applied.");
    } else if (canUseCanvas && targets.length > 0) {
      let processed = 0;
      for (const target of targets) {
        report(0.1 + (0.75 * processed) / targets.length, "Optimizing images");
        processed += 1;
        const original = target.stream.contents;
        const result = await recompressJpeg(original, settings.imageQuality, settings.maxImageDimension);
        if (!result || result.bytes.byteLength + 256 >= original.byteLength) {
          imagesSkipped += 1;
          continue;
        }
        const newDict = doc.context.obj({
          Type: "XObject",
          Subtype: "Image",
          Width: result.width,
          Height: result.height,
          ColorSpace: "DeviceRGB",
          BitsPerComponent: 8,
          Filter: "DCTDecode",
          Length: result.bytes.byteLength,
        });
        const newStream = PDFRawStream.of(newDict, result.bytes);
        doc.context.assign(target.ref, newStream);
        imagesRecompressed += 1;
        // Release the previous buffer early.
        target.stream.contents = new Uint8Array(0);
      }
    }
    if (imagesFound === 0) {
      notes.push("No raster JPEG images were found in this PDF, so there was nothing to recompress.");
    } else {
      notes.push(
        `${imagesRecompressed} of ${imagesFound} JPEG image${imagesFound === 1 ? "" : "s"} re-encoded` +
          (imagesSkipped > 0 ? ` (${imagesSkipped} kept as-is because re-encoding would not help or is unsafe)` : "") +
          ".",
      );
    }
  }

  report(0.88, "Rewriting PDF");
  const optimized = await doc.save({ useObjectStreams: true });
  const newSize = optimized.byteLength;

  if (newSize >= originalSize) {
    notes.push(
      "This PDF is already well optimized: the rewritten file would not be smaller, so the original file is offered unchanged.",
    );
    report(1, "Done");
    return {
      bytes,
      originalSize,
      newSize: originalSize,
      imagesRecompressed: 0,
      imagesSkipped,
      notes,
    };
  }

  const savedPercent = ((originalSize - newSize) / originalSize) * 100;
  notes.push(`Reduced by ${savedPercent.toFixed(1)}% (${originalSize - newSize} bytes).`);
  report(1, "Done");
  return {
    bytes: optimized,
    originalSize,
    newSize,
    imagesRecompressed,
    imagesSkipped,
    notes,
  };
}
