"use client";

import { useEffect } from "react";
import { useEditorStore } from "@/lib/editor/editor-store";
import { useEditorUiStore } from "@/lib/editor/ui-store";
import { clampAnnotationPosition, translateAnnotation } from "@/lib/editor/editor-utils";
import { pageDisplaySize } from "@/lib/pdf/page-mapping";
import { sanitizeFilename } from "@/lib/utils";

function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}

/** Global editor keyboard shortcuts (undo/redo, delete, nudge, zoom, export, escape). */
export function useEditorShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const state = useEditorStore.getState();
      const ui = useEditorUiStore.getState();
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key;

      // Let inputs and text areas keep their native editing shortcuts (including undo).
      if (isEditable(event.target)) return;

      if (mod && key.toLowerCase() === "s") {
        event.preventDefault();
        if (state.status !== "ready") return;
        ui.openExportDialog({
          pageIds: null,
          fileName: `${sanitizeFilename(state.fileName)}-edited.pdf`,
          title: "Download PDF",
          selectionOnly: false,
        });
        return;
      }

      if (mod && key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
        return;
      }

      if (mod && key.toLowerCase() === "y") {
        event.preventDefault();
        state.redo();
        return;
      }

      if (mod && (key === "+" || key === "=")) {
        event.preventDefault();
        state.zoomIn();
        return;
      }

      if (mod && key === "-") {
        event.preventDefault();
        state.zoomOut();
        return;
      }

      if (mod && key === "0") {
        event.preventDefault();
        state.setZoom(1);
        return;
      }

      if (key === "Escape") {
        if (state.editingTextId) {
          state.stopEditingText(false);
          return;
        }
        if (state.selectedAnnotationId) {
          state.selectAnnotation(null);
          return;
        }
        if (state.activeTool !== "select") state.setActiveTool("select");
        return;
      }

      if (key === "Delete" || key === "Backspace") {
        if (!state.selectedAnnotationId) return;
        event.preventDefault();
        state.removeAnnotation(state.selectedAnnotationId);
        return;
      }

      if (key.startsWith("Arrow") && state.selectedAnnotationId) {
        const ann = state.annotations.find((a) => a.id === state.selectedAnnotationId);
        const page = ann ? state.pages.find((p) => p.id === ann.pageId) : null;
        if (!ann || !page) return;
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx = key === "ArrowLeft" ? -step : key === "ArrowRight" ? step : 0;
        const dy = key === "ArrowUp" ? -step : key === "ArrowDown" ? step : 0;
        const size = pageDisplaySize(page);
        state.updateAnnotation(
          ann.id,
          (current) => clampAnnotationPosition(translateAnnotation(current, dx, dy), size.width, size.height),
          { label: "Move object", coalesce: true },
        );
        return;
      }

      if (key === "?" || (key === "/" && event.shiftKey)) {
        event.preventDefault();
        ui.setShortcutsOpen(true);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
