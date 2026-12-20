import type { PDFPageProxy } from "pdfjs-dist";
import { MAX_CANVAS_DIMENSION, MAX_CANVAS_PIXELS } from "@/lib/config";

/** Minimal structural page type so both PDF.js proxies and test doubles can be passed. */
export type RenderablePage = Pick<PDFPageProxy, "getViewport" | "render">;

export interface RenderHandle {
  promise: Promise<boolean>;
  cancel: () => void;
}

export interface RenderToCanvasOptions {
  /** Device pixels per PDF point (zoom * devicePixelRatio). */
  scale: number;
  /** Absolute display rotation in degrees (base page rotation + user rotation). */
  rotation: number;
  background?: string;
}

/** Shrinks a device scale so the resulting canvas never exceeds the pixel / dimension guards. */
export function clampRenderScale(scale: number, widthPts: number, heightPts: number): number {
  const safeScale = Math.max(0.05, scale);
  const pixels = widthPts * heightPts * safeScale * safeScale;
  let result = safeScale;
  if (pixels > MAX_CANVAS_PIXELS) result = Math.sqrt(MAX_CANVAS_PIXELS / (widthPts * heightPts));
  const longest = Math.max(widthPts, heightPts) * result;
  if (longest > MAX_CANVAS_DIMENSION) result *= MAX_CANVAS_DIMENSION / longest;
  return Math.max(0.05, result);
}

function isCancelled(error: unknown): boolean {
  return !!error && typeof error === "object" && (error as { name?: string }).name === "RenderingCancelledException";
}

/**
 * Renders a PDF page into a canvas. The canvas is sized in device pixels and the caller controls
 * its CSS size. Returns a handle whose `promise` resolves to `true` when the render finished and
 * `false` when it was cancelled. Cancellation is safe to call at any time.
 */
export function renderPageToCanvas(
  page: RenderablePage,
  canvas: HTMLCanvasElement,
  options: RenderToCanvasOptions,
): RenderHandle {
  let cancelled = false;
  let task: ReturnType<RenderablePage["render"]> | null = null;
  const promise = (async () => {
    try {
      const viewport = page.getViewport({ scale: options.scale, rotation: options.rotation });
      const width = Math.max(1, Math.floor(viewport.width));
      const height = Math.max(1, Math.floor(viewport.height));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      if (cancelled) return false;
      task = page.render({
        canvas,
        viewport,
        background: options.background ?? "#ffffff",
      });
      await task.promise;
      return !cancelled;
    } catch (error) {
      if (cancelled || isCancelled(error)) return false;
      throw error;
    } finally {
      task = null;
    }
  })();

  return {
    promise,
    cancel: () => {
      if (cancelled) return;
      cancelled = true;
      try {
        task?.cancel();
      } catch {
        // Already finished.
      }
    },
  };
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The browser could not encode the image."));
      },
      type,
      quality,
    );
  });
}

export interface RasterizedPage {
  blob: Blob;
  widthPx: number;
  heightPx: number;
  scale: number;
}

/** Renders a page to an offscreen canvas and encodes it as PNG or JPEG. */
export async function rasterizePage(
  page: RenderablePage,
  options: {
    /** Requested pixels per PDF point. */
    scale: number;
    rotation: number;
    type?: "image/jpeg" | "image/png";
    quality?: number;
    background?: string;
  },
): Promise<RasterizedPage> {
  const rotation = ((options.rotation % 360) + 360) % 360;
  const base = page.getViewport({ scale: 1, rotation });
  const scale = clampRenderScale(options.scale, base.width, base.height);
  const canvas = document.createElement("canvas");
  let handle: RenderHandle | null = null;
  try {
    handle = renderPageToCanvas(page, canvas, {
      scale,
      rotation,
      background: options.background ?? "#ffffff",
    });
    const ok = await handle.promise;
    if (!ok) throw new Error("Rendering was cancelled.");
    const blob = await canvasToBlob(canvas, options.type ?? "image/jpeg", options.quality ?? 0.92);
    return { blob, widthPx: canvas.width, heightPx: canvas.height, scale };
  } finally {
    // Release the backing store as soon as the pixels have been encoded.
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** A redaction box in page display points. */
export interface RedactionBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  color: string;
}

/**
 * Renders a page and permanently paints redaction boxes into the pixels. The result is a flat
 * raster image with no hidden text layer — used to rebuild redacted pages on export.
 */
export async function rasterizePageWithRedactions(
  page: RenderablePage,
  options: {
    scale: number;
    rotation: number;
    boxes: RedactionBox[];
    type?: "image/jpeg" | "image/png";
    quality?: number;
  },
): Promise<RasterizedPage> {
  const rotation = ((options.rotation % 360) + 360) % 360;
  const base = page.getViewport({ scale: 1, rotation });
  const scale = clampRenderScale(options.scale, base.width, base.height);
  const canvas = document.createElement("canvas");
  try {
    const handle = renderPageToCanvas(page, canvas, { scale, rotation, background: "#ffffff" });
    const ok = await handle.promise;
    if (!ok) throw new Error("Rendering was cancelled.");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is not available in this browser.");
    for (const box of options.boxes) {
      const cx = (box.x + box.w / 2) * scale;
      const cy = (box.y + box.h / 2) * scale;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((box.rotation * Math.PI) / 180);
      ctx.fillStyle = box.color || "#000000";
      ctx.fillRect((-box.w / 2) * scale, (-box.h / 2) * scale, box.w * scale, box.h * scale);
      ctx.restore();
    }
    const blob = await canvasToBlob(canvas, options.type ?? "image/jpeg", options.quality ?? 0.92);
    return { blob, widthPx: canvas.width, heightPx: canvas.height, scale };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
