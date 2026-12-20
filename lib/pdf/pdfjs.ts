import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { PDF_WORKER_PATH } from "@/lib/config";

let configured = false;

/** Configures PDF.js to use the self-hosted worker copied into /public. Idempotent. */
export function ensurePdfWorker(): void {
  if (configured || typeof window === "undefined") return;
  configured = true;
  try {
    pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_PATH;
  } catch {
    // Worker configuration failure is surfaced when a document is loaded.
  }
}

export { pdfjs };
export type { PDFDocumentProxy, PDFPageProxy };
