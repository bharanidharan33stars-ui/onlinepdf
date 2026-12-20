"use client";

import type { ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { LoadedPageInfo } from "@/lib/pdf/pdf-loader";
import { LazyPageThumb } from "@/components/pdf/lazy-page-thumb";
import { cn } from "@/lib/utils";

/** Display-space geometry of a loaded page from PDF.js. */
export function infoDisplaySize(info: LoadedPageInfo, extraRotation = 0): { width: number; height: number; rotation: number } {
  const rotation = (((info.baseRotation + extraRotation) % 360) + 360) % 360;
  return rotation % 180 === 0 ? { width: info.width, height: info.height, rotation } : { width: info.height, height: info.width, rotation };
}

/**
 * Small real page preview (rendered with PDF.js) with an overlay layer that can use
 * container query units (cqw) to size previews relative to the page width.
 */
export function MiniPagePreview({
  doc,
  pageNumber,
  page,
  extraRotation = 0,
  children,
  className,
  label,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  page: LoadedPageInfo;
  extraRotation?: number;
  children?: ReactNode;
  className?: string;
  label?: string;
}) {
  const display = infoDisplaySize(page, extraRotation);
  return (
    <div
      className={cn("relative w-full max-w-[240px] overflow-hidden rounded-xl border border-line bg-white shadow-card", className)}
      style={{ containerType: "inline-size" }}
      data-testid="mini-preview"
      aria-label={label}
      role={label ? "img" : undefined}
    >
      <LazyPageThumb doc={doc} pageNumber={pageNumber} rotation={display.rotation} aspect={display.width / Math.max(1, display.height)} alt="" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">{children}</div>
    </div>
  );
}
