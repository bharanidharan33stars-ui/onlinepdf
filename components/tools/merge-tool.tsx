"use client";

import { useCallback, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Combine, FileText, Plus, Trash2 } from "lucide-react";
import { MAX_FILE_SIZE_MB } from "@/lib/config";
import { createId, formatBytes, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { openPdfWithPassword, validatePdfFile } from "@/lib/pdf/pdf-loader";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { downloadBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { PasswordPanel, ToolDropzone, ToolError } from "./tool-ui";
import { ResultPanel } from "./parts";
import { StepHeading, ToolCard } from "./tool-shell";

interface MergeItem {
  id: string;
  file: File;
  bytes: Uint8Array;
  password?: string;
  pageCount: number;
}

interface PendingPassword {
  file: File;
  bytes: Uint8Array;
  message: string;
  wrong: boolean;
}

export function MergeTool() {
  const [items, setItems] = useState<MergeItem[]>([]);
  const [pending, setPending] = useState<PendingPassword | null>(null);
  const [pendingBusy, setPendingBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ bytes: Uint8Array; name: string; pages: number } | null>(null);
  const remainingRef = useRef<File[]>([]);
  const dragIndexRef = useRef<number | null>(null);

  const addFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setResult(null);
    setAdding(true);
    const queue = [...files];
    const added: MergeItem[] = [];
    while (queue.length > 0) {
      const file = queue.shift() as File;
      let bytes: Uint8Array;
      try {
        bytes = await validatePdfFile(file);
      } catch (err) {
        setError(describePdfError(err).message);
        continue;
      }
      try {
        const loaded = await openPdfWithPassword(bytes);
        const pageCount = loaded.numPages;
        void loaded.destroy().catch(() => undefined);
        added.push({ id: createId("merge"), file, bytes, pageCount });
      } catch (err) {
        const info = describePdfError(err);
        if (info.code === "PASSWORD_REQUIRED" || info.code === "WRONG_PASSWORD") {
          remainingRef.current = queue;
          setPending({ file, bytes, message: info.message, wrong: info.code === "WRONG_PASSWORD" });
          break;
        }
        setError(info.message);
      }
    }
    if (added.length > 0) setItems((prev) => [...prev, ...added]);
    setAdding(false);
  }, []);

  const submitPending = useCallback(
    async (password: string) => {
      if (!pending) return;
      setPendingBusy(true);
      try {
        const loaded = await openPdfWithPassword(pending.bytes, password);
        const pageCount = loaded.numPages;
        void loaded.destroy().catch(() => undefined);
        setItems((prev) => [...prev, { id: createId("merge"), file: pending.file, bytes: pending.bytes, password, pageCount }]);
        setPending(null);
        setPendingBusy(false);
        const rest = remainingRef.current;
        remainingRef.current = [];
        if (rest.length > 0) void addFiles(rest);
      } catch (err) {
        const info = describePdfError(err);
        setPendingBusy(false);
        if (info.code === "WRONG_PASSWORD" || info.code === "PASSWORD_REQUIRED") {
          setPending({ ...pending, wrong: info.code === "WRONG_PASSWORD", message: info.message });
        } else {
          setPending(null);
          setError(info.message);
        }
      }
    },
    [addFiles, pending],
  );

  const move = (index: number, direction: -1 | 1) => {
    setItems((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = prev.slice();
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setResult(null);
  };

  const remove = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    setResult(null);
  };

  const onDragStart = (index: number) => {
    dragIndexRef.current = index;
  };

  const onDropOn = (index: number) => {
    const from = dragIndexRef.current;
    dragIndexRef.current = null;
    if (from === null || from === index) return;
    setItems((prev) => {
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      next.splice(index, 0, moved);
      return next;
    });
    setResult(null);
  };

  const merge = async () => {
    if (items.length < 2) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const output = await runPdfTask("merge", {
        files: items.map((item) => ({ name: item.file.name, bytes: item.bytes, password: item.password })),
      });
      const base = sanitizeFilename(items[0].file.name.replace(/\.pdf$/i, ""), "merged");
      setResult({
        bytes: output.bytes,
        name: `${base}-merged.pdf`,
        pages: items.reduce((sum, item) => sum + item.pageCount, 0),
      });
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setRunning(false);
  };

  const totalPages = items.reduce((sum, item) => sum + item.pageCount, 0);

  return (
    <div className="space-y-5">
      <ToolCard>
        <StepHeading step={1} title="Add PDF files" hint={items.length > 0 ? `${items.length} ${items.length === 1 ? "file" : "files"} · ${totalPages} pages` : undefined} />
        {pending ? (
          <PasswordPanel
            fileName={pending.file.name}
            message={pending.message}
            wrong={pending.wrong}
            busy={pendingBusy}
            onSubmit={(password) => void submitPending(password)}
            onCancel={() => {
              remainingRef.current = [];
              setPending(null);
            }}
          />
        ) : (
          <ToolDropzone
            accept="pdf"
            multiple
            compact={items.length > 0}
            onFiles={(files) => void addFiles(files)}
            busy={adding}
            busyLabel="Checking PDFs…"
            title={items.length > 0 ? "Add more PDFs" : "Select PDF files to merge"}
            description="Drop two or more PDFs here, or click to browse. You can reorder them before merging."
            testId="tool-dropzone"
          />
        )}
        <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
      </ToolCard>

      {items.length > 0 ? (
        <ToolCard>
          <StepHeading
            step={2}
            title="Arrange the order"
            hint={
              <span className="inline-flex items-center gap-1">
                <Plus aria-hidden className="size-3.5" /> Drag rows or use the arrows
              </span>
            }
          />
          <ul className="space-y-2.5" data-testid="merge-list">
            {items.map((item, index) => (
              <li
                key={item.id}
                draggable
                onDragStart={() => onDragStart(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => onDropOn(index)}
                data-testid={`merge-item-${index}`}
                className="flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 shadow-sm transition-colors hover:border-blue-200"
              >
                <span className="flex size-7 shrink-0 cursor-grab items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600" title="Drag to reorder">
                  {index + 1}
                </span>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <FileText aria-hidden className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{item.file.name}</p>
                  <p className="text-xs text-muted">
                    {item.pageCount} {item.pageCount === 1 ? "page" : "pages"} · {formatBytes(item.file.size)}
                    {item.password ? " · unlocked" : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Move ${item.file.name} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-slate-100 hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                    <ArrowUp aria-hidden className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${item.file.name} down`}
                    disabled={index === items.length - 1}
                    onClick={() => move(index, 1)}
                    className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-slate-100 hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
                  >
                    <ArrowDown aria-hidden className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${item.file.name}`}
                    onClick={() => remove(item.id)}
                    className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-red-50 hover:text-danger"
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              onClick={() => void merge()}
              loading={running}
              disabled={items.length < 2 || adding || !!pending}
              leftIcon={<Combine aria-hidden className="size-5" />}
              data-testid="merge-submit"
            >
              {running ? "Merging…" : `Merge ${items.length} PDFs`}
            </Button>
            {items.length < 2 ? <span className="text-sm text-muted">Add at least two PDFs to merge.</span> : null}
          </div>
        </ToolCard>
      ) : null}

      {result ? (
        <ResultPanel
          title="Your merged PDF is ready"
          description={`Combined ${items.length} files into one document with ${result.pages} pages, keeping everything on this device.`}
          fileName={result.name}
          fileSize={result.bytes.byteLength}
          meta={`${result.pages} pages`}
          onDownload={() => downloadBytes(result.bytes, result.name)}
          downloadLabel="Download merged PDF"
        />
      ) : null}

      {items.length === 0 && !pending ? (
        <Alert tone="privacy" title="Nothing leaves your browser">
          Each file is opened and validated locally. Merged documents are assembled on your device — the maximum size per file is {MAX_FILE_SIZE_MB} MB.
        </Alert>
      ) : null}
    </div>
  );
}
