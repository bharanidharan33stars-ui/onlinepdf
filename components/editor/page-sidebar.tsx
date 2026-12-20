"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  Download,
  FileInput,
  FilePlus2,
  Files,
  RotateCcw,
  RotateCw,
  Scissors,
  Trash2,
  X,
} from "lucide-react";
import { useEditorStore, computeDropIndex } from "@/lib/editor/editor-store";
import { getSourceDocument } from "@/lib/editor/source-registry";
import { useEditorUiStore } from "@/lib/editor/ui-store";
import { createExport } from "@/lib/editor/export-service";
import { LazyPageThumb } from "@/components/pdf/lazy-page-thumb";
import { Spinner } from "@/components/ui/feedback";
import { pageDisplaySize, totalPageRotation } from "@/lib/pdf/page-mapping";
import { cn, downloadBytes, formatBytes, sanitizeFilename, sleep } from "@/lib/utils";

export interface PageSidebarProps {
  className?: string;
  onRequestClose?: () => void;
}

function PageAction({
  icon,
  label,
  onClick,
  disabled,
  danger,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        "flex h-12 flex-col items-center justify-center gap-1 rounded-lg border border-transparent px-0.5 text-center text-[9.5px] font-medium leading-[1.05] transition-colors",
        danger ? "text-danger hover:bg-red-50" : "text-slate-600 hover:bg-slate-100 hover:text-ink",
        disabled && "cursor-not-allowed opacity-40 hover:bg-transparent",
      )}
    >
      <span aria-hidden className="[&_svg]:size-4">
        {icon}
      </span>
      {label}
    </button>
  );
}

/** Left panel: page thumbnails, multi-selection, drag-to-reorder and page operations. */
export function PageSidebar({ className, onRequestClose }: PageSidebarProps) {
  const pages = useEditorStore((s) => s.pages);
  const selectedPageIds = useEditorStore((s) => s.selectedPageIds);
  const selectedPageId = useEditorStore((s) => s.selectedPageId);
  const selectPage = useEditorStore((s) => s.selectPage);
  const movePage = useEditorStore((s) => s.movePage);
  const addBlankPage = useEditorStore((s) => s.addBlankPage);
  const deletePages = useEditorStore((s) => s.deletePages);
  const duplicatePages = useEditorStore((s) => s.duplicatePages);
  const rotatePages = useEditorStore((s) => s.rotatePages);
  const reversePages = useEditorStore((s) => s.reversePages);
  const insertPdfFile = useEditorStore((s) => s.insertPdfFile);
  const fileName = useEditorStore((s) => s.fileName);
  const fileSize = useEditorStore((s) => s.fileSize);
  const openExportDialog = useEditorUiStore((s) => s.openExportDialog);
  const showToast = useEditorUiStore((s) => s.showToast);

  const insertRef = useRef<HTMLInputElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; after: boolean } | null>(null);
  const [splitting, setSplitting] = useState(false);

  const selectedIndex = selectedPageId ? pages.findIndex((p) => p.id === selectedPageId) : -1;

  const handleInsertPdf = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    let info = await insertPdfFile(file);
    if (info && (info.code === "PASSWORD_REQUIRED" || info.code === "WRONG_PASSWORD")) {
      const password = window.prompt(info.message || "This PDF is password-protected. Enter its password:");
      if (password) info = await insertPdfFile(file, password);
      else info = null;
    }
    if (info) showToast(info.message, "error");
    else showToast("Pages inserted from the PDF.", "success");
  };

  const handleDelete = () => {
    if (pages.length <= 1) return;
    const ok = deletePages(selectedPageIds.length > 0 ? selectedPageIds : selectedPageId ? [selectedPageId] : []);
    if (!ok) showToast("At least one page must remain in the document.", "error");
  };

  const handleExtract = () => {
    const ids = selectedPageIds.length > 0 ? selectedPageIds : selectedPageId ? [selectedPageId] : [];
    if (ids.length === 0) return;
    openExportDialog({
      pageIds: ids,
      fileName: `${sanitizeFilename(fileName)}-pages.pdf`,
      title: ids.length > 1 ? `Extract ${ids.length} pages` : "Extract page",
      selectionOnly: true,
    });
  };

  const handleDownloadSelected = () => {
    const ids = selectedPageIds.length > 0 ? selectedPageIds : selectedPageId ? [selectedPageId] : [];
    openExportDialog({
      pageIds: ids.length > 0 ? ids : null,
      fileName: ids.length > 0 ? `${sanitizeFilename(fileName)}-selection.pdf` : `${sanitizeFilename(fileName)}-edited.pdf`,
      title: ids.length > 1 ? "Download selected pages" : "Download page",
      selectionOnly: ids.length > 0,
    });
  };

  const handleSplit = async () => {
    if (splitting || pages.length < 2) return;
    setSplitting(true);
    const base = sanitizeFilename(fileName);
    try {
      const count = pages.length;
      for (let i = 0; i < count; i += 1) {
        const page = pages[i];
        const result = await createExport({ pageIds: [page.id] });
        downloadBytes(result.bytes, `${base}-page-${i + 1}.pdf`);
        if (i < count - 1) await sleep(350);
      }
      showToast(`Saved ${count} single-page PDFs. Allow multiple downloads if your browser asks.`, "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Splitting failed.", "error");
    } finally {
      setSplitting(false);
    }
  };

  const onDragStart = (event: DragEvent<HTMLLIElement>, id: string) => {
    setDragId(id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  };

  const onDragOver = (event: DragEvent<HTMLLIElement>, id: string) => {
    if (!dragId || dragId === id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const rect = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    setDropTarget((current) => (current && current.id === id && current.after === after ? current : { id, after }));
  };

  const onDrop = (event: DragEvent<HTMLLIElement>, id: string) => {
    event.preventDefault();
    const dragged = dragId ?? event.dataTransfer.getData("text/plain");
    if (!dragged) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    const from = pages.findIndex((p) => p.id === dragged);
    const to = computeDropIndex(pages, dragged, id, after);
    if (from >= 0 && from !== to) movePage(from, to);
    setDragId(null);
    setDropTarget(null);
  };

  return (
    <aside className={cn("flex h-full min-h-0 flex-col bg-white", className)} aria-label="Pages panel">
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-line px-3">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
          Pages
          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-600">{pages.length}</span>
        </h2>
        {onRequestClose ? (
          <button type="button" onClick={onRequestClose} aria-label="Close pages panel" className="rounded-md p-1 text-muted hover:bg-slate-100 hover:text-ink lg:hidden">
            <X aria-hidden className="size-4" />
          </button>
        ) : null}
      </div>

      <div className="editor-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-3">
        <ul className="flex flex-col gap-2.5" aria-label="Page thumbnails">
          {pages.map((page, index) => {
            const doc = page.sourceId === "blank" ? null : getSourceDocument(page.sourceId);
            const display = pageDisplaySize(page);
            const selected = selectedPageIds.includes(page.id);
            const isPrimary = selectedPageId === page.id;
            const dropping = dropTarget?.id === page.id;
            return (
              <li
                key={page.id}
                draggable
                onDragStart={(event) => onDragStart(event, page.id)}
                onDragEnd={() => {
                  setDragId(null);
                  setDropTarget(null);
                }}
                onDragOver={(event) => onDragOver(event, page.id)}
                onDrop={(event) => onDrop(event, page.id)}
                className={cn("relative rounded-lg transition-opacity", dragId === page.id && "opacity-40", dropping && dropTarget?.after && "after:absolute after:-bottom-1.5 after:left-1 after:right-1 after:h-0.5 after:rounded-full after:bg-primary")}
              >
                {dropping && !dropTarget?.after ? <span aria-hidden className="absolute -top-1.5 left-1 right-1 z-10 h-0.5 rounded-full bg-primary" /> : null}
                <button
                  type="button"
                  onClick={(event) => {
                    selectPage(page.id, event.ctrlKey || event.metaKey || event.shiftKey);
                    document.getElementById(`page-${page.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
                  }}
                  aria-pressed={selected}
                  aria-label={`Page ${index + 1}${selected ? ", selected" : ""}`}
                  className={cn(
                    "group relative block w-full overflow-hidden rounded-lg border bg-white text-left shadow-sm transition-all",
                    selected ? "border-primary ring-2 ring-primary/25" : "border-line hover:border-slate-300 hover:shadow",
                  )}
                >
                  {doc ? (
                    <LazyPageThumb doc={doc} pageNumber={page.sourceIndex + 1} rotation={totalPageRotation(page)} aspect={display.width / display.height} alt={`Page ${index + 1}`} />
                  ) : (
                    <div className="w-full bg-white" style={{ aspectRatio: `${display.width} / ${display.height}` }} aria-hidden />
                  )}
                  <span className={cn("absolute left-1 top-1 flex size-5 items-center justify-center rounded-md text-[10px] font-semibold tabular-nums shadow-sm", isPrimary ? "bg-primary text-white" : "bg-white/90 text-slate-600 ring-1 ring-slate-200")}>
                    {index + 1}
                  </span>
                  {page.rotation !== 0 ? (
                    <span className="absolute right-1 top-1 rounded bg-slate-900/70 px-1 py-0.5 text-[9px] font-medium text-white">{totalPageRotation(page)}°</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="shrink-0 border-t border-line p-2">
        <div className="grid grid-cols-4 gap-0.5">
          <PageAction icon={<FilePlus2 />} label="Add page" onClick={addBlankPage} />
          <PageAction icon={<FileInput />} label="Insert PDF" onClick={() => insertRef.current?.click()} />
          <PageAction icon={<Copy />} label="Duplicate" onClick={() => duplicatePages(selectedPageIds.length ? selectedPageIds : [selectedPageId ?? pages[0].id])} />
          <PageAction icon={<Trash2 />} label="Delete" onClick={handleDelete} disabled={pages.length <= 1} danger />
          <PageAction icon={<RotateCw />} label="Rotate right" onClick={() => rotatePages(selectedPageIds.length ? selectedPageIds : [selectedPageId ?? pages[0].id], 90)} />
          <PageAction icon={<RotateCcw />} label="Rotate left" onClick={() => rotatePages(selectedPageIds.length ? selectedPageIds : [selectedPageId ?? pages[0].id], -90)} />
          <PageAction icon={<ArrowUp />} label="Move up" onClick={() => selectedIndex > 0 && movePage(selectedIndex, selectedIndex - 1)} disabled={selectedIndex <= 0} />
          <PageAction icon={<ArrowDown />} label="Move down" onClick={() => selectedIndex >= 0 && selectedIndex < pages.length - 1 && movePage(selectedIndex, selectedIndex + 1)} disabled={selectedIndex < 0 || selectedIndex >= pages.length - 1} />
          <PageAction icon={<ArrowUpDown />} label="Reverse" onClick={reversePages} disabled={pages.length < 2} />
          <PageAction icon={<Scissors />} label="Extract" onClick={handleExtract} />
          <PageAction icon={splitting ? <Spinner className="size-4" /> : <Files />} label="Split" onClick={() => void handleSplit()} disabled={splitting || pages.length < 2} />
          <PageAction icon={<Download />} label="Download" onClick={handleDownloadSelected} />
        </div>
        <p className="mt-1.5 truncate px-1 text-[10.5px] text-muted" title={fileName}>
          {fileName} · {formatBytes(fileSize)}
        </p>
        <input ref={insertRef} type="file" accept="application/pdf" className="sr-only" aria-label="Insert pages from another PDF" onChange={(event) => void handleInsertPdf(event)} />
      </div>
    </aside>
  );
}
