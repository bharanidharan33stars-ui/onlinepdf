import type { EditorSnapshot } from "@/types/editor";
import type {
  CompressResult,
  CompressSettings,
  EncryptSettings,
  ImageInput,
  ImagesToPdfSettings,
  MetadataFields,
  PageNumberSettings,
  SplitOutput,
  SplitRange,
  WatermarkSettings,
} from "@/types/pdf";
import type { ExportJob, ExportResult } from "./export-core";
import type { UnlockResult } from "./operations";

/** Task descriptions accepted by the PDF worker. */
export type PdfWorkerTask =
  | { type: "export"; payload: ExportJob }
  | { type: "merge"; payload: { files: { name: string; bytes: Uint8Array; password?: string }[] } }
  | { type: "split"; payload: { bytes: Uint8Array; password?: string; ranges: SplitRange[]; baseName: string } }
  | { type: "rotate"; payload: { bytes: Uint8Array; password?: string; delta: number; pageIndices?: number[] } }
  | { type: "delete-pages"; payload: { bytes: Uint8Array; password?: string; pageIndices: number[] } }
  | { type: "organize"; payload: { bytes: Uint8Array; password?: string; order: number[] } }
  | { type: "reverse"; payload: { bytes: Uint8Array; password?: string } }
  | { type: "extract"; payload: { bytes: Uint8Array; password?: string; pageIndices: number[] } }
  | {
      type: "watermark";
      payload: { bytes: Uint8Array; password?: string; settings: WatermarkSettings };
    }
  | {
      type: "page-numbers";
      payload: { bytes: Uint8Array; password?: string; settings: PageNumberSettings };
    }
  | { type: "images-to-pdf"; payload: { images: ImageInput[]; settings: ImagesToPdfSettings } }
  | { type: "protect"; payload: { bytes: Uint8Array; password?: string; settings: EncryptSettings } }
  | { type: "unlock"; payload: { bytes: Uint8Array; password: string } }
  | { type: "read-metadata"; payload: { bytes: Uint8Array; password?: string } }
  | { type: "write-metadata"; payload: { bytes: Uint8Array; fields: MetadataFields; password?: string } }
  | { type: "compress"; payload: { bytes: Uint8Array; password?: string; settings: CompressSettings } };

export type PdfWorkerTaskType = PdfWorkerTask["type"];

export interface BytesResult {
  bytes: Uint8Array;
}

/** Maps each task type to the shape of its result. */
export interface PdfTaskResultMap {
  export: ExportResult;
  merge: BytesResult;
  split: { outputs: SplitOutput[] };
  rotate: BytesResult;
  "delete-pages": BytesResult;
  organize: BytesResult;
  reverse: BytesResult;
  extract: BytesResult;
  watermark: BytesResult;
  "page-numbers": BytesResult;
  "images-to-pdf": BytesResult;
  protect: BytesResult;
  unlock: UnlockResult;
  "read-metadata": MetadataFields;
  "write-metadata": BytesResult;
  compress: CompressResult;
}

export type PdfTaskResult<T extends PdfWorkerTaskType> = PdfTaskResultMap[T];

export interface WorkerRequestMessage {
  id: number;
  task: PdfWorkerTask;
  /** Absolute base URL for static assets (e.g. https://example.com) so the worker can fetch fonts. */
  assetBase?: string;
}

export type WorkerResponseMessage =
  | { id: number; kind: "progress"; progress: number; stage?: string }
  | { id: number; kind: "result"; result: unknown }
  | { id: number; kind: "error"; message: string; code?: string };

/**
 * Editor export is described by `EditorSnapshot`-like fields. This helper is used by tests
 * and the export dialog to make sure only pages present in `pages` are exported.
 */
export function selectPagesForExport(snapshot: EditorSnapshot, pageIds?: string[]): EditorSnapshot {
  if (!pageIds || pageIds.length === 0) return snapshot;
  const allowed = new Set(pageIds);
  const pages = snapshot.pages.filter((p) => allowed.has(p.id));
  const ids = new Set(pages.map((p) => p.id));
  return { pages, annotations: snapshot.annotations.filter((a) => ids.has(a.pageId)) };
}
