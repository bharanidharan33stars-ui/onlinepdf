"use client";

import { CANVAS_PADDING_PX, PAGE_GAP_PX } from "@/lib/config";
import { useEditorStore } from "@/lib/editor/editor-store";
import { PageView } from "./page-view";

/** Scrollable stack of pages. */
export function PdfCanvas() {
  const pages = useEditorStore((s) => s.pages);
  return (
    <div
      className="flex min-h-full w-max min-w-full flex-col items-center"
      style={{ padding: CANVAS_PADDING_PX, gap: PAGE_GAP_PX }}
      data-testid="pdf-canvas"
    >
      {pages.map((page, index) => (
        <PageView key={page.id} page={page} index={index} />
      ))}
    </div>
  );
}
