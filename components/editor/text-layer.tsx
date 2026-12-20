"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { PDFPageProxy } from "pdfjs-dist";
import { pdfjs } from "@/lib/pdf/pdfjs";
import { cn } from "@/lib/utils";

export interface PdfTextLayerProps {
  page: PDFPageProxy;
  /** Absolute display rotation in degrees. */
  rotation: number;
  zoom: number;
  /** When true the layer accepts pointer events so text can be selected. */
  active: boolean;
}

/**
 * Selectable text rendered invisibly on top of the page canvas (PDF.js TextLayer).
 * Used by the highlight tool to turn real text selections into highlight annotations.
 */
export function PdfTextLayer({ page, rotation, zoom, active }: PdfTextLayerProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let layer: pdfjs.TextLayer | null = null;
    container.replaceChildren();

    (async () => {
      try {
        const textContent = await page.getTextContent();
        if (cancelled) return;
        const viewport = page.getViewport({ scale: zoom, rotation });
        layer = new pdfjs.TextLayer({ textContentSource: textContent, container, viewport });
        await layer.render();
      } catch {
        // Rendering is cancelled when the page scrolls away, zooms or the tool changes.
      }
    })();

    return () => {
      cancelled = true;
      try {
        layer?.cancel();
      } catch {
        // Already finished.
      }
      container.replaceChildren();
    };
  }, [page, rotation, zoom]);

  const style = {
    "--total-scale-factor": zoom,
    "--scale-round-x": "1px",
    "--scale-round-y": "1px",
  } as CSSProperties;

  return (
    <div className={cn("editor-text-layer-wrap", active && "is-active")} data-testid="text-layer-wrap">
      <div ref={containerRef} className="editor-text-layer" style={style} />
    </div>
  );
}
