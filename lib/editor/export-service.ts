"use client";

import type { RedactionAnnotation } from "@/types/editor";
import type { EncryptSettings } from "@/types/pdf";
import { REDACTION_RASTER_SCALE } from "@/lib/config";
import { pageDisplaySize, totalPageRotation } from "@/lib/pdf/page-mapping";
import { rasterizePageWithRedactions, type RedactionBox } from "@/lib/pdf/pdf-renderer";
import { runPdfTask } from "@/lib/pdf/worker-client";
import type { ExportJob, ExportResult, ExportSource, RedactionRaster } from "@/lib/pdf/export-core";
import { ensurePdfWorker } from "@/lib/pdf/pdfjs";
import { loadEditorPageProxy, useEditorStore } from "./editor-store";

export interface CreateExportOptions {
  /** Restrict the export to these page ids (in document order). */
  pageIds?: string[] | null;
  encrypt?: EncryptSettings;
  metadata?: ExportJob["metadata"];
  onProgress?: (progress: number, stage?: string) => void;
}

export interface CreatedExport extends ExportResult {
  fileName: string;
  pageCount: number;
}

function blobToBytes(blob: Blob): Promise<Uint8Array> {
  return blob.arrayBuffer().then((buffer) => new Uint8Array(buffer));
}

/**
 * Builds the final PDF for the current editor document:
 *  1. Rasterizes pages that contain secure redactions (burning the boxes into the pixels) so the
 *     covered text/images are genuinely removed when the page is rebuilt as an image-only page.
 *  2. Hands the job to the PDF Web Worker (pdf-lib) which arranges pages, draws annotations,
 *     optionally encrypts and serializes the document.
 */
export async function createExport(options: CreateExportOptions = {}): Promise<CreatedExport> {
  const state = useEditorStore.getState();
  if (state.status !== "ready") throw new Error("No document is open.");
  const main = state.sources.main;
  if (!main) throw new Error("The original PDF data is not available. Please open the file again.");

  const report = (progress: number, stage?: string) => options.onProgress?.(Math.max(0, Math.min(1, progress)), stage);
  const selected = options.pageIds && options.pageIds.length > 0 ? new Set(options.pageIds) : null;
  const pages = selected ? state.pages.filter((p) => selected.has(p.id)) : state.pages.slice();
  if (pages.length === 0) throw new Error("Select at least one page to export.");
  const pageIds = new Set(pages.map((p) => p.id));
  const annotations = state.annotations.filter((a) => pageIds.has(a.pageId));

  report(0.02, "Preparing export");
  ensurePdfWorker();

  // --- 1. Secure redaction rasterization ------------------------------------------------
  const redactionPages = pages.filter(
    (page) => page.sourceId !== "blank" && annotations.some((a) => a.pageId === page.id && a.kind === "redaction"),
  );
  const redactions: RedactionRaster[] = [];
  for (let i = 0; i < redactionPages.length; i += 1) {
    const page = redactionPages[i];
    const display = pageDisplaySize(page);
    report(0.04 + (0.18 * i) / redactionPages.length, "Flattening redacted pages");
    const proxy = await loadEditorPageProxy(page);
    if (!proxy) throw new Error("A page with redactions could not be loaded.");
    try {
      const boxes: RedactionBox[] = annotations
        .filter((a): a is RedactionAnnotation => a.pageId === page.id && a.kind === "redaction")
        .map((a) => ({ x: a.x, y: a.y, w: a.w, h: a.h, rotation: a.rotation, color: a.color }));
      const raster = await rasterizePageWithRedactions(proxy, {
        scale: REDACTION_RASTER_SCALE,
        rotation: totalPageRotation(page),
        boxes,
        type: "image/jpeg",
        quality: 0.92,
      });
      redactions.push({
        pageId: page.id,
        jpeg: await blobToBytes(raster.blob),
        widthPts: display.width,
        heightPts: display.height,
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    } finally {
      proxy.cleanup();
    }
  }

  // --- 2. Assemble the worker job ---------------------------------------------------------
  const sources: Record<string, ExportSource> = {};
  for (const page of pages) {
    if (page.sourceId === "main" || page.sourceId === "blank") continue;
    if (sources[page.sourceId]) continue;
    const record = state.sources[page.sourceId];
    if (!record) throw new Error("An inserted PDF is missing. Please insert it again.");
    sources[page.sourceId] = { bytes: record.bytes, name: record.name, password: record.password };
  }
  const mainSource: ExportSource = { bytes: main.bytes, name: main.name, password: main.password };
  const job: ExportJob = {
    main: mainSource,
    sources,
    pages,
    annotations,
    redactions,
    encrypt: options.encrypt,
    metadata: options.metadata,
    useObjectStreams: true,
  };

  const workerProgress = (p: number, stage?: string) => {
    report(0.24 + p * 0.76, stage ?? "Building PDF");
  };
  const result = await runPdfTask("export", job, workerProgress);

  return {
    ...result,
    fileName: state.fileName,
    pageCount: pages.length,
  };
}
