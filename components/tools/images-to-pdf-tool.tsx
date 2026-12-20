"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileImage, Images, Trash2 } from "lucide-react";
import type { ImageInput, ImagesToPdfSettings } from "@/types/pdf";
import { MAX_FILE_SIZE_BYTES, MAX_IMAGE_SIZE_MB } from "@/lib/config";
import { createId, dataUrlToBytes, downloadBytes, formatBytes, sanitizeFilename } from "@/lib/utils";
import { errorMessage } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { loadImageFile } from "@/lib/editor/image-loader";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { Segmented } from "@/components/ui/segmented";
import { ResultPanel } from "./parts";
import { ToolError, ToolDropzone } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";

interface ImageItem {
  id: string;
  name: string;
  size: number;
  src: string;
  bytes: Uint8Array;
  mime: string;
  width: number;
  height: number;
}

export function ImagesToPdfTool() {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<ImagesToPdfSettings["pageSize"]>("a4");
  const [orientation, setOrientation] = useState<ImagesToPdfSettings["orientation"]>("auto");
  const [margin, setMargin] = useState(24);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const dragIndexRef = useRef<number | null>(null);

  const addFiles = async (files: File[]) => {
    setAddError(null);
    setResult(null);
    setAdding(true);
    const added: ImageItem[] = [];
    const errors: string[] = [];
    for (const file of files) {
      try {
        const loaded = await loadImageFile(file, { maxSide: 2400, maxSizeBytes: MAX_FILE_SIZE_BYTES });
        const { bytes, mime } = dataUrlToBytes(loaded.src);
        added.push({
          id: createId("img"),
          name: loaded.name,
          size: file.size,
          src: loaded.src,
          bytes,
          mime: mime === "image/png" ? "image/png" : "image/jpeg",
          width: loaded.width,
          height: loaded.height,
        });
      } catch (err) {
        errors.push(`${file.name}: ${errorMessage(err, "could not be read")}`);
      }
    }
    if (added.length > 0) setItems((prev) => [...prev, ...added]);
    if (errors.length > 0) setAddError(errors.slice(0, 3).join(" "));
    setAdding(false);
  };

  const move = (index: number, direction: -1 | 1) => {
    setResult(null);
    setItems((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = prev.slice();
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const remove = (id: string) => {
    setResult(null);
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const dropOn = (index: number) => {
    const from = dragIndexRef.current;
    dragIndexRef.current = null;
    if (from === null || from === index) return;
    setResult(null);
    setItems((prev) => {
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      next.splice(index, 0, moved);
      return next;
    });
  };

  const create = async () => {
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const images: ImageInput[] = items.map((item) => ({
        name: item.name,
        bytes: item.bytes,
        mime: item.mime,
        width: item.width,
        height: item.height,
      }));
      const settings: ImagesToPdfSettings = { pageSize, orientation, margin, quality: 0.92 };
      const output = await runPdfTask("images-to-pdf", { images, settings });
      const base = sanitizeFilename(items[0]?.name.replace(/\.[^.]+$/, "") ?? "images", "images");
      setResult({ bytes: output.bytes, name: `${base}.pdf` });
    } catch (err) {
      setError(errorMessage(err, "Could not create the PDF."));
    }
    setRunning(false);
  };

  return (
    <div className="space-y-5">
      <ToolCard>
        <StepHeading step={1} title="Add JPG or PNG images" hint={items.length > 0 ? `${items.length} ${items.length === 1 ? "image" : "images"}` : `Up to ${MAX_IMAGE_SIZE_MB} MB per image`} />
        <ToolDropzone
          accept="images"
          multiple
          compact={items.length > 0}
          onFiles={(files) => void addFiles(files)}
          busy={adding}
          busyLabel="Reading images…"
          title={items.length > 0 ? "Add more images" : "Select images to convert"}
          description="Drop JPG or PNG images here, or click to browse. Each image becomes one PDF page."
          testId="images-dropzone"
        />
        <ToolError message={addError} onDismiss={() => setAddError(null)} className="mt-4" />
      </ToolCard>

      {items.length > 0 ? (
        <>
          <ToolCard>
            <StepHeading step={2} title="Arrange your images" hint="Drag or use the arrows to change the page order" />
            <ul className="space-y-2.5" data-testid="images-list">
              {items.map((item, index) => (
                <li
                  key={item.id}
                  draggable
                  onDragStart={() => (dragIndexRef.current = index)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => dropOn(index)}
                  data-testid={`image-item-${index}`}
                  className="flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 shadow-sm transition-colors hover:border-blue-200"
                >
                  <span className="flex size-7 shrink-0 cursor-grab items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600" title="Drag to reorder">
                    {index + 1}
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.src} alt="" className="checkerboard size-12 shrink-0 rounded-lg border border-line object-contain" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink" title={item.name}>
                      {item.name}
                    </p>
                    <p className="text-xs text-muted">
                      {item.width} × {item.height} px · {formatBytes(item.size)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${item.name} up`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                      className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-slate-100 hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ArrowUp aria-hidden className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${item.name} down`}
                      disabled={index === items.length - 1}
                      onClick={() => move(index, 1)}
                      className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-slate-100 hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                      <ArrowDown aria-hidden className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => remove(item.id)}
                      className="flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-red-50 hover:text-danger"
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </ToolCard>

          <ToolCard>
            <StepHeading step={3} title="Page settings" />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Page size" htmlFor="img-page-size" hint={pageSize === "fit" ? "Page matches each image's proportions." : "Images are centered and scaled to fit."}>
                <Select id="img-page-size" value={pageSize} onChange={(event) => { setPageSize(event.target.value as ImagesToPdfSettings["pageSize"]); setResult(null); }}>
                  <option value="a4">A4 (210 × 297 mm)</option>
                  <option value="letter">US Letter (8.5 × 11 in)</option>
                  <option value="fit">Fit to image</option>
                </Select>
              </Field>
              {pageSize !== "fit" ? (
                <>
                  <Field label="Orientation" htmlFor="img-orientation">
                    <Segmented
                      ariaLabel="Orientation"
                      value={orientation}
                      onChange={(value) => {
                        setOrientation(value);
                        setResult(null);
                      }}
                      options={[
                        { value: "auto", label: "Auto" },
                        { value: "portrait", label: "Portrait" },
                        { value: "landscape", label: "Landscape" },
                      ]}
                    />
                  </Field>
                  <Field label="Margin" htmlFor="img-margin">
                    <Select id="img-margin" value={String(margin)} onChange={(event) => { setMargin(parseInt(event.target.value, 10)); setResult(null); }}>
                      <option value="0">No margin</option>
                      <option value="12">Small (12 pt)</option>
                      <option value="24">Medium (24 pt)</option>
                      <option value="48">Large (48 pt)</option>
                    </Select>
                  </Field>
                </>
              ) : (
                <Field label="Margin" htmlFor="img-margin-fit">
                  <Select id="img-margin-fit" value={String(margin)} onChange={(event) => { setMargin(parseInt(event.target.value, 10)); setResult(null); }}>
                    <option value="0">No margin</option>
                    <option value="12">Small (12 pt)</option>
                    <option value="24">Medium (24 pt)</option>
                    <option value="48">Large (48 pt)</option>
                  </Select>
                </Field>
              )}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={() => void create()} loading={running} leftIcon={<Images aria-hidden className="size-5" />} data-testid="images-submit">
                {running ? "Creating PDF…" : `Create PDF from ${items.length} ${items.length === 1 ? "image" : "images"}`}
              </Button>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                <FileImage aria-hidden className="size-4 text-primary" /> JPG images stay JPEG; PNG transparency is flattened onto white.
              </span>
            </div>
            <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
          </ToolCard>
        </>
      ) : null}

      {result ? (
        <ResultPanel
          title="Your PDF is ready"
          description={`Created a ${items.length}-page PDF from your images.`}
          fileName={result.name}
          fileSize={result.bytes.byteLength}
          meta={`${items.length} ${items.length === 1 ? "page" : "pages"}`}
          onDownload={() => downloadBytes(result.bytes, result.name)}
          downloadLabel="Download PDF"
        />
      ) : null}
    </div>
  );
}
