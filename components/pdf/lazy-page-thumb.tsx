"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { renderPageToCanvas, type RenderHandle } from "@/lib/pdf/pdf-renderer";
import { cn } from "@/lib/utils";

export interface LazyPageThumbProps {
  doc: PDFDocumentProxy;
  /** 1-based page number. */
  pageNumber: number;
  /** Absolute rotation in degrees (defaults to the page's own rotation when omitted). */
  rotation?: number;
  /** Fixed CSS width in pixels. When omitted the thumbnail fills its container width. */
  width?: number;
  /** Optional known aspect ratio (width / height) so the placeholder has the right size before loading. */
  aspect?: number;
  className?: string;
  canvasClassName?: string;
  alt?: string;
}

/**
 * Lazily renders a PDF page into a small canvas. Rendering only starts when the thumbnail
 * scrolls near the viewport, and any in-flight render is cancelled when inputs change or the
 * component unmounts.
 */
export function LazyPageThumb({ doc, pageNumber, rotation, width, aspect, className, canvasClassName, alt }: LazyPageThumbProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [inView, setInView] = useState(false);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [renderRotation, setRenderRotation] = useState<number | null>(null);
  const [ratio, setRatio] = useState(aspect ?? 0.72);
  const [rendered, setRendered] = useState(false);
  const [measuredWidth, setMeasuredWidth] = useState(width ?? 0);

  // Keep the last known aspect in sync when a new one is supplied.
  useEffect(() => {
    if (aspect && aspect > 0) setRatio(aspect);
  }, [aspect]);

  // Observe visibility (with a generous margin so nearby pages are ready before scrolling)
  // and measure the container width for responsive thumbnails.
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const measure = () => setMeasuredWidth(el.clientWidth);
    measure();
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(el);
    }
    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
    } else {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) setInView(true);
            else if (entry.boundingClientRect.width === 0) setInView(false);
          }
        },
        { rootMargin: "600px 0px" },
      );
      intersectionObserver.observe(el);
    }
    return () => {
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
    };
  }, []);

  // Load the page proxy once visible.
  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    (async () => {
      try {
        const proxy = await doc.getPage(pageNumber);
        if (cancelled) return;
        const absRotation = typeof rotation === "number" ? rotation : proxy.rotate || 0;
        const viewport = proxy.getViewport({ scale: 1, rotation: absRotation });
        if (viewport.width > 0 && viewport.height > 0) setRatio(viewport.width / viewport.height);
        setRenderRotation(absRotation);
        setPage(proxy);
      } catch {
        // The document may have been destroyed while loading; ignore.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, pageNumber, rotation, inView]);

  const renderWidth = width ?? measuredWidth;

  // Render into the canvas once the page, rotation and size are known.
  useEffect(() => {
    if (!page || renderRotation === null || renderWidth < 4) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let handle: RenderHandle | null = null;
    let cancelled = false;
    const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    const base = page.getViewport({ scale: 1, rotation: renderRotation });
    const scale = Math.max(0.05, (renderWidth / Math.max(1, base.width)) * dpr);
    try {
      handle = renderPageToCanvas(page, canvas, { scale, rotation: renderRotation, background: "#ffffff" });
      handle.promise
        .then((ok) => {
          if (!cancelled && ok) setRendered(true);
        })
        .catch(() => undefined);
    } catch {
      // Rendering can fail if the document was destroyed.
    }
    return () => {
      cancelled = true;
      handle?.cancel();
    };
  }, [page, renderRotation, renderWidth]);

  return (
    <div
      ref={wrapperRef}
      className={cn("relative overflow-hidden bg-white", !rendered && "page-skeleton", className)}
      style={{ width: width ?? "100%", aspectRatio: String(ratio) }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={alt ?? `Page ${pageNumber} preview`}
        className={cn("block h-full w-full transition-opacity duration-200", rendered ? "opacity-100" : "opacity-0", canvasClassName)}
      />
    </div>
  );
}
