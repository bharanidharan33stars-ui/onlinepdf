"use client";

import { useCallback, useEffect, useRef } from "react";
import { CANVAS_PADDING_PX } from "@/lib/config";
import { useEditorStore } from "@/lib/editor/editor-store";
import { pageDisplaySize } from "@/lib/pdf/page-mapping";
import { ToolRail } from "./tool-rail";
import { PageSidebar } from "./page-sidebar";
import { PropertiesPanel } from "./properties-panel";
import { PdfCanvas } from "./pdf-canvas";
import { EditorToolbar } from "./editor-toolbar";
import { SignatureDialog } from "./signature-dialog";
import { ExportDialog } from "./export-dialog";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { Toasts } from "./toasts";
import { useEditorShortcuts } from "./use-editor-shortcuts";

/** Full editor workspace: toolbar, pages sidebar, tool rail, canvas and properties panel. */
export function EditorWorkspace() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const leftPanelOpen = useEditorStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useEditorStore((s) => s.rightPanelOpen);
  const setLeftPanel = useEditorStore((s) => s.setLeftPanel);
  const setRightPanel = useEditorStore((s) => s.setRightPanel);
  const fitMode = useEditorStore((s) => s.fitMode);
  const pagesCount = useEditorStore((s) => s.pages.length);
  const selectedPageId = useEditorStore((s) => s.selectedPageId);
  const isDirty = useEditorStore((s) => s.isDirty);

  useEditorShortcuts();

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  const applyFit = useCallback((mode: "fit-width" | "fit-page") => {
    const el = scrollRef.current;
    if (!el) return;
    const state = useEditorStore.getState();
    const page = state.pages.find((p) => p.id === state.selectedPageId) ?? state.pages[0];
    if (!page) return;
    const size = pageDisplaySize(page);
    const availableWidth = Math.max(80, el.clientWidth - CANVAS_PADDING_PX * 2 - 2);
    const availableHeight = Math.max(80, el.clientHeight - CANVAS_PADDING_PX * 2 - 2);
    const zoom = mode === "fit-page" ? Math.min(availableWidth / size.width, availableHeight / size.height) : availableWidth / size.width;
    const rounded = Math.round(zoom * 100) / 100;
    if (Math.abs(rounded - state.zoom) < 0.005 && state.fitMode === mode) return;
    state.applyFitZoom(rounded, mode);
  }, []);

  // Keep "fit width / fit page" in sync with the viewport and selected page.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const compute = () => {
      const state = useEditorStore.getState();
      if (state.fitMode === "custom") return;
      applyFit(state.fitMode);
    };
    compute();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(compute);
    observer.observe(el);
    return () => observer.disconnect();
  }, [applyFit, fitMode, pagesCount, selectedPageId]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface">
      <EditorToolbar onFit={applyFit} />

      <div className="flex min-h-0 flex-1">
        {leftPanelOpen ? (
          <>
            <div className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[1px] lg:hidden" onClick={() => setLeftPanel(false)} aria-hidden />
            <PageSidebar
              onRequestClose={() => setLeftPanel(false)}
              className="fixed inset-y-0 left-0 z-50 w-64 animate-slide-up border-r border-line shadow-pop lg:static lg:z-auto lg:w-56 lg:translate-x-0 lg:animate-none lg:shadow-none"
            />
          </>
        ) : null}

        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1">
            <ToolRail variant="rail" className="hidden md:flex" />

            <div ref={scrollRef} className="editor-scroll workspace-bg relative min-h-0 flex-1 overflow-auto" data-testid="editor-scroll">
              <PdfCanvas />
            </div>

            {rightPanelOpen ? (
              <>
                <div className="fixed inset-0 z-40 bg-slate-900/30 backdrop-blur-[1px] xl:hidden" onClick={() => setRightPanel(false)} aria-hidden />
                <PropertiesPanel
                  onRequestClose={() => setRightPanel(false)}
                  className="fixed inset-y-0 right-0 z-50 w-[min(20rem,88vw)] border-l border-line shadow-pop xl:static xl:z-auto xl:w-72 xl:shadow-none"
                />
              </>
            ) : null}
          </div>

          <ToolRail variant="bottom" className="md:hidden" />
        </div>
      </div>

      <SignatureDialog />
      <ExportDialog />
      <ShortcutsDialog />
      <Toasts />
    </div>
  );
}
