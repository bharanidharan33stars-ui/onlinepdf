"use client";

import type { ReactNode } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Check } from "lucide-react";
import type { LoadedPageInfo } from "@/lib/pdf/pdf-loader";
import { cn } from "@/lib/utils";
import { LazyPageThumb } from "@/components/pdf/lazy-page-thumb";

export interface PagePickerProps {
  doc: PDFDocumentProxy;
  pages: LoadedPageInfo[];
  /** Selected page indices (0-based). */
  selected: ReadonlySet<number>;
  onToggle: (index: number, additive: boolean) => void;
  /** Extra clockwise rotation per page index (0-based), for previews. */
  rotations?: Record<number, number>;
  /** Optional per-tile label override (e.g. new position after reordering). */
  labels?: (index: number) => ReactNode;
  /** Optional overlay controls rendered on each tile (must stop propagation on click). */
  actions?: (index: number) => ReactNode;
  disabled?: boolean;
  testIdPrefix?: string;
  className?: string;
  ariaLabel?: (index: number, selected: boolean) => string;
  /** Optional HTML5 drag-and-drop reordering hooks (index = source page index). */
  drag?: {
    onDragStart: (index: number) => void;
    onDropOn: (index: number) => void;
  };
}

export function pageAspect(page: LoadedPageInfo | undefined, extraRotation = 0): number | undefined {
  if (!page) return undefined;
  const rotation = (((page.baseRotation + extraRotation) % 360) + 360) % 360;
  const w = rotation % 180 === 0 ? page.width : page.height;
  const h = rotation % 180 === 0 ? page.height : page.width;
  return w / Math.max(1, h);
}

/** Responsive grid of selectable PDF page thumbnails. */
export function PagePicker({
  doc,
  pages,
  selected,
  onToggle,
  rotations,
  labels,
  actions,
  disabled = false,
  testIdPrefix = "page-tile",
  className,
  ariaLabel,
  drag,
}: PagePickerProps) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5", className)}>
      {pages.map((page, index) => {
        const isSelected = selected.has(index);
        const rotation = ((page.baseRotation + (rotations?.[index] ?? 0)) % 360 + 360) % 360;
        return (
          <div key={index} className="group relative">
            <button
              type="button"
              aria-pressed={isSelected}
              aria-label={ariaLabel ? ariaLabel(index, isSelected) : `Page ${index + 1}${isSelected ? ", selected" : ""}`}
              disabled={disabled}
              data-testid={`${testIdPrefix}-${index + 1}`}
              data-selected={isSelected ? "true" : "false"}
              draggable={!!drag}
              onDragStart={drag ? () => drag.onDragStart(index) : undefined}
              onDragOver={drag ? (event) => event.preventDefault() : undefined}
              onDrop={
                drag
                  ? (event) => {
                      event.preventDefault();
                      drag.onDropOn(index);
                    }
                  : undefined
              }
              onClick={(event) => onToggle(index, event.ctrlKey || event.metaKey || event.shiftKey)}
              className={cn(
                "relative block w-full overflow-hidden rounded-xl border-2 bg-white text-left shadow-sm transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                isSelected
                  ? "border-primary ring-4 ring-primary/15"
                  : "border-line hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-card",
                disabled && "cursor-not-allowed opacity-70",
              )}
            >
              <LazyPageThumb
                doc={doc}
                pageNumber={index + 1}
                rotation={rotation}
                aspect={pageAspect(page, rotations?.[index] ?? 0)}
                alt={`Page ${index + 1} thumbnail`}
              />
              <span
                className={cn(
                  "pointer-events-none absolute left-2 top-2 inline-flex h-6 min-w-6 items-center justify-center rounded-lg px-1.5 text-xs font-semibold shadow-sm",
                  isSelected ? "bg-primary text-white" : "bg-white/95 text-ink ring-1 ring-line",
                )}
              >
                {labels ? labels(index) : index + 1}
              </span>
              {isSelected ? (
                <span className="pointer-events-none absolute right-2 top-2 flex size-6 items-center justify-center rounded-full bg-primary text-white shadow-sm ring-2 ring-white">
                  <Check aria-hidden className="size-3.5" strokeWidth={3} />
                </span>
              ) : null}
            </button>
            {actions ? (
              <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5 opacity-100 transition-opacity sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                {actions(index)}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** Small icon button laid over a page tile. */
export function TileActionButton({
  label,
  onClick,
  disabled,
  children,
  testId,
  tone = "default",
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
  testId?: string;
  tone?: "default" | "danger" | "primary";
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-testid={testId}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        "flex size-8 items-center justify-center rounded-lg border bg-white/95 shadow-sm backdrop-blur transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        tone === "danger" && "text-danger hover:border-red-200 hover:bg-red-50",
        tone === "primary" && "text-primary hover:border-blue-200 hover:bg-primary-soft",
        tone === "default" && "text-slate-600 hover:border-blue-200 hover:bg-primary-soft hover:text-primary",
      )}
    >
      {children}
    </button>
  );
}

export function selectAllExcept(all: number[], excluded: number[]): Set<number> {
  const skip = new Set(excluded);
  return new Set(all.filter((n) => !skip.has(n)));
}
