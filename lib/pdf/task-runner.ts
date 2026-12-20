import { FONT_BASE_PATH } from "@/lib/config";
import type { InterFontSet } from "./fonts";
import { INTER_FONT_FILES, type FontVariant } from "./fonts";
import type { PdfTaskResult, PdfWorkerTask, PdfWorkerTaskType } from "./worker-protocol";
import { buildExportPdf } from "./export-core";
import { compressPdf } from "./compress";
import {
  addPageNumbers,
  addWatermark,
  deletePdfPages,
  extractPdfPages,
  imagesToPdf,
  mergePdfs,
  organizePdfPages,
  protectPdf,
  readMetadata,
  reversePdfPages,
  rotatePdfPages,
  splitPdf,
  unlockPdf,
  writeMetadata,
} from "./operations";

export type ProgressReporter = (progress: number, stage?: string) => void;

const fontCache = new Map<string, Promise<InterFontSet | undefined>>();

/**
 * Fetches the bundled Inter fonts for embedding. Returns undefined when the fonts cannot
 * be loaded; callers then transparently fall back to Helvetica.
 */
export function loadInterFonts(assetBase = ""): Promise<InterFontSet | undefined> {
  const base = assetBase.replace(/\/$/, "");
  const cached = fontCache.get(base);
  if (cached) return cached;
  const promise = (async (): Promise<InterFontSet | undefined> => {
    try {
      const entries = await Promise.all(
        (Object.entries(INTER_FONT_FILES) as [FontVariant, string][]).map(async ([variant, file]) => {
          const response = await fetch(`${base}${FONT_BASE_PATH}/${file}`);
          if (!response.ok) throw new Error(`Font request failed (${response.status})`);
          const bytes = new Uint8Array(await response.arrayBuffer());
          return [variant, bytes] as const;
        }),
      );
      const set = {} as InterFontSet;
      for (const [variant, bytes] of entries) set[variant] = bytes;
      return set;
    } catch {
      return undefined;
    }
  })();
  fontCache.set(base, promise);
  return promise;
}

/** Executes one PDF task. Shared by the Web Worker and the inline (main thread) fallback. */
export async function executePdfTask<T extends PdfWorkerTaskType>(
  task: Extract<PdfWorkerTask, { type: T }>,
  report: ProgressReporter,
  assetBase = "",
): Promise<PdfTaskResult<T>> {
  const current: PdfWorkerTask = task;
  switch (current.type) {
    case "export": {
      const payload = current.payload;
      const fonts = payload.interFonts ?? (await loadInterFonts(assetBase));
      return (await buildExportPdf({ ...payload, interFonts: fonts }, report)) as PdfTaskResult<T>;
    }
    case "merge": {
      report(0.2, "Merging");
      return ({ bytes: await mergePdfs(current.payload.files) } as PdfTaskResult<T>);
    }
    case "split": {
      report(0.2, "Splitting");
      const outputs = await splitPdf(current.payload.bytes, {
        password: current.payload.password,
        ranges: current.payload.ranges,
        baseName: current.payload.baseName,
      });
      return ({ outputs } as PdfTaskResult<T>);
    }
    case "rotate": {
      report(0.2, "Rotating");
      const bytes = await rotatePdfPages(current.payload.bytes, {
        password: current.payload.password,
        delta: current.payload.delta,
        pageIndices: current.payload.pageIndices,
      });
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "delete-pages": {
      report(0.2, "Deleting pages");
      const bytes = await deletePdfPages(current.payload.bytes, {
        password: current.payload.password,
        pageIndices: current.payload.pageIndices,
      });
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "organize": {
      report(0.2, "Arranging pages");
      const bytes = await organizePdfPages(current.payload.bytes, {
        password: current.payload.password,
        order: current.payload.order,
      });
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "reverse": {
      report(0.2, "Reversing pages");
      const bytes = await reversePdfPages(current.payload.bytes, { password: current.payload.password });
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "extract": {
      report(0.2, "Extracting pages");
      const bytes = await extractPdfPages(current.payload.bytes, {
        password: current.payload.password,
        pageIndices: current.payload.pageIndices,
      });
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "watermark": {
      report(0.2, "Adding watermark");
      const fonts = await loadInterFonts(assetBase);
      const bytes = await addWatermark(current.payload.bytes, current.payload.settings, {
        password: current.payload.password,
        interFonts: fonts,
      });
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "page-numbers": {
      report(0.2, "Adding page numbers");
      const fonts = await loadInterFonts(assetBase);
      const bytes = await addPageNumbers(current.payload.bytes, current.payload.settings, {
        password: current.payload.password,
        interFonts: fonts,
      });
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "images-to-pdf": {
      report(0.2, "Building PDF");
      const bytes = await imagesToPdf(current.payload.images, current.payload.settings);
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "protect": {
      report(0.2, "Encrypting");
      const bytes = await protectPdf(current.payload.bytes, {
        password: current.payload.password,
        settings: current.payload.settings,
      });
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "unlock": {
      report(0.2, "Unlocking");
      const result = await unlockPdf(current.payload.bytes, current.payload.password);
      return (result as PdfTaskResult<T>);
    }
    case "read-metadata": {
      const fields = await readMetadata(current.payload.bytes, current.payload.password);
      return (fields as PdfTaskResult<T>);
    }
    case "write-metadata": {
      report(0.2, "Saving metadata");
      const bytes = await writeMetadata(current.payload.bytes, current.payload.fields, {
        password: current.payload.password,
      });
      return ({ bytes } as PdfTaskResult<T>);
    }
    case "compress": {
      const result = await compressPdf(current.payload.bytes, current.payload.settings, {
        password: current.payload.password,
        onProgress: report,
      });
      return (result as PdfTaskResult<T>);
    }
    default: {
      const exhaustive: never = current;
      throw new Error(`Unsupported task: ${JSON.stringify(exhaustive)}`);
    }
  }
}
