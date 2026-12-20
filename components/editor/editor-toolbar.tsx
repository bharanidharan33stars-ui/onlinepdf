"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import {
  Download,
  Keyboard,
  Maximize,
  PanelLeft,
  PanelRight,
  Redo2,
  Scan,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEditorStore } from "@/lib/editor/editor-store";
import { useEditorUiStore } from "@/lib/editor/ui-store";
import { cn, sanitizeFilename } from "@/lib/utils";

export interface EditorToolbarProps {
  onFit: (mode: "fit-width" | "fit-page") => void;
}

function ToolbarButton({
  label,
  onClick,
  disabled,
  active,
  children,
  className,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink disabled:pointer-events-none disabled:opacity-35",
        active && "bg-primary-soft text-primary hover:bg-primary-soft hover:text-primary",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span aria-hidden className="mx-0.5 hidden h-5 w-px bg-line sm:block" />;
}

/** Top application bar: filename, history, zoom, panels, shortcuts and export. */
export function EditorToolbar({ onFit }: EditorToolbarProps) {
  const fileName = useEditorStore((s) => s.fileName);
  const setFileName = useEditorStore((s) => s.setFileName);
  const isDirty = useEditorStore((s) => s.isDirty);
  const past = useEditorStore((s) => s.past);
  const future = useEditorStore((s) => s.future);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const zoom = useEditorStore((s) => s.zoom);
  const zoomIn = useEditorStore((s) => s.zoomIn);
  const zoomOut = useEditorStore((s) => s.zoomOut);
  const setZoom = useEditorStore((s) => s.setZoom);
  const fitMode = useEditorStore((s) => s.fitMode);
  const leftPanelOpen = useEditorStore((s) => s.leftPanelOpen);
  const rightPanelOpen = useEditorStore((s) => s.rightPanelOpen);
  const toggleLeftPanel = useEditorStore((s) => s.toggleLeftPanel);
  const toggleRightPanel = useEditorStore((s) => s.toggleRightPanel);
  const resetDocument = useEditorStore((s) => s.resetDocument);
  const openExportDialog = useEditorUiStore((s) => s.openExportDialog);
  const setShortcutsOpen = useEditorUiStore((s) => s.setShortcutsOpen);

  const [name, setName] = useState(fileName);
  useEffect(() => setName(fileName), [fileName]);

  const commitName = () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === fileName) {
      setName(fileName);
      return;
    }
    setFileName(trimmed);
  };

  const onNameKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === "Escape") {
      setName(fileName);
      event.currentTarget.blur();
    }
  };

  const closeDocument = () => {
    if (isDirty && !window.confirm("Close this document? Unsaved changes will be lost.")) return;
    resetDocument();
  };

  return (
    <header className="flex h-12 shrink-0 items-center gap-1.5 border-b border-line bg-white px-2 sm:px-3" aria-label="Editor toolbar">
      <Link
        href="/"
        aria-label="PDFCraft home"
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-primary transition-colors hover:bg-primary-soft"
      >
        <span aria-hidden className="flex size-6 items-center justify-center rounded-md bg-gradient-to-br from-primary to-primary-dark text-[11px] font-bold text-white">P</span>
      </Link>

      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none sm:max-w-[300px]">
        <label htmlFor="editor-filename" className="sr-only">
          File name
        </label>
        <input
          id="editor-filename"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={commitName}
          onKeyDown={onNameKeyDown}
          spellCheck={false}
          className="h-7 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 text-[13px] font-medium text-ink outline-none transition-colors hover:border-line focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20"
          title="Rename the document"
        />
        <span
          aria-label={isDirty ? "Unsaved changes" : "No unsaved changes"}
          title={isDirty ? "Unsaved changes" : "No unsaved changes"}
          className={cn("size-1.5 shrink-0 rounded-full", isDirty ? "bg-amber-500" : "bg-green-500")}
        />
      </div>

      <Divider />

      <div className="hidden items-center gap-0.5 sm:flex">
        <ToolbarButton label={past.length ? `Undo ${past[past.length - 1].label}` : "Undo"} onClick={undo} disabled={past.length === 0}>
          <Undo2 aria-hidden className="size-4" />
        </ToolbarButton>
        <ToolbarButton label={future.length ? `Redo ${future[0].label}` : "Redo"} onClick={redo} disabled={future.length === 0}>
          <Redo2 aria-hidden className="size-4" />
        </ToolbarButton>
      </div>

      <Divider />

      <div className="hidden items-center gap-0.5 md:flex">
        <ToolbarButton label="Zoom out" onClick={zoomOut} disabled={zoom <= 0.25}>
          <ZoomOut aria-hidden className="size-4" />
        </ToolbarButton>
        <button
          type="button"
          onClick={() => setZoom(1)}
          title="Reset zoom to 100%"
          aria-label={`Zoom ${Math.round(zoom * 100)} percent, reset to 100%`}
          className="h-8 min-w-12 rounded-lg px-1 text-xs font-semibold tabular-nums text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink"
        >
          {Math.round(zoom * 100)}%
        </button>
        <ToolbarButton label="Zoom in" onClick={zoomIn} disabled={zoom >= 4}>
          <ZoomIn aria-hidden className="size-4" />
        </ToolbarButton>
        <ToolbarButton label="Fit width" onClick={() => onFit("fit-width")} active={fitMode === "fit-width"}>
          <Scan aria-hidden className="size-4" />
        </ToolbarButton>
        <ToolbarButton label="Fit page" onClick={() => onFit("fit-page")} active={fitMode === "fit-page"}>
          <Maximize aria-hidden className="size-4" />
        </ToolbarButton>
      </div>

      <div className="flex flex-1 items-center justify-end gap-0.5">
        <ToolbarButton label="Toggle pages panel" onClick={toggleLeftPanel} active={leftPanelOpen}>
          <PanelLeft aria-hidden className="size-4" />
        </ToolbarButton>
        <ToolbarButton label="Toggle properties panel" onClick={toggleRightPanel} active={rightPanelOpen}>
          <PanelRight aria-hidden className="size-4" />
        </ToolbarButton>
        <ToolbarButton label="Keyboard shortcuts" onClick={() => setShortcutsOpen(true)} className="hidden sm:inline-flex">
          <Keyboard aria-hidden className="size-4" />
        </ToolbarButton>
        <button
          type="button"
          onClick={() =>
            openExportDialog({
              pageIds: null,
              fileName: `${sanitizeFilename(fileName)}-edited.pdf`,
              title: "Download PDF",
              selectionOnly: false,
            })
          }
          className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white shadow-sm shadow-blue-600/20 transition-colors hover:bg-primary-dark"
        >
          <Download aria-hidden className="size-3.5" />
          <span className="hidden sm:inline">Download</span>
        </button>
        <ToolbarButton label="Close document" onClick={closeDocument} className="ml-0.5">
          <X aria-hidden className="size-4" />
        </ToolbarButton>
      </div>
    </header>
  );
}
