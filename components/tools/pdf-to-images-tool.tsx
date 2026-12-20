"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, FileImage, Images } from "lucide-react";
import type { RasterizedPage } from "@/lib/pdf/pdf-renderer";
import { rasterizePage } from "@/lib/pdf/pdf-renderer";
import { cn, downloadBlob, formatBytes, sanitizeFilename, sleep } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { ProgressBar } from "@/components/ui/feedback";
import { PagePicker } from "./page-picker";
import { SinglePdfPicker, SourceHeader } from "./parts";
import { ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

export type ImageFormat = "jpg" | "png";

interface RenderedImage {
  pageNumber: number;
  name: string;
  size: number;
  url: string;
  widthPx: number;
  heightPx: number;
  blob: Blob;
}

const SCALE_OPTIONS: Record<ImageFormat, { value: string; label: string }[]> = {
  jpg: [
    { value: "1", label: "72 DPI — screen" },
    { value: "1.5", label: "108 DPI — balanced" },
    { value: "2", label: "144 DPI — high quality" },
    { value: "3", label: "216 DPI — print" },
  ],
  png: [
    { value: "1", label: "72 DPI — smallest files" },
    { value: "1.5", label: "108 DPI — balanced" },
    { value: "2", label: "144 DPI — high quality" },
    { value: "3", label: "216 DPI — print" },
  ],
};

export function PdfToImagesTool({ format }: { format: ImageFormat }) {
  const pdf = useSinglePdf();
  const label = format === "jpg" ? "JPG" : "PNG";
  if (!pdf.source) {
    return (
      <SinglePdfPicker
        pdf={pdf}
        title={`Select the PDF to convert to ${label}`}
        description={`Drop it here or click to browse. Every page becomes a ${label} image you can download individually.`}
      />
    );
  }
  return <ConvertWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} format={format} />;
}

function ConvertWorkspace({ source, onReset, format }: { source: LoadedPdfSource; onReset: () => void; format: ImageFormat }) {
  const label = format === "jpg" ? "JPG" : "PNG";
  const [scaleValue, setScaleValue] = useState("2");
  const [quality, setQuality] = useState(0.9);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(source.pages.map((_, i) => i)));
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<RenderedImage[] | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const imagesRef = useRef<RenderedImage[]>([]);
  const aliveRef = useRef(true);

  // Revoke object URLs when results are replaced or the workspace unmounts.
  const releaseImages = (list: RenderedImage[]) => {
    for (const image of list) URL.revokeObjectURL(image.url);
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      releaseImages(imagesRef.current);
      imagesRef.current = [];
    };
  }, []);

  const baseName = useMemo(() => sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document"), [source.file.name]);
  const scale = parseFloat(scaleValue);
  const mime = format === "jpg" ? "image/jpeg" : "image/png";
  const ext = format === "jpg" ? "jpg" : "png";

  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const convert = async () => {
    setError(null);
    if (selected.size === 0) {
      setError("Select at least one page to convert.");
      return;
    }
    if (imagesRef.current.length > 0) releaseImages(imagesRef.current);
    imagesRef.current = [];
    setImages(null);
    setRunning(true);
    setProgress(0);
    const indices = [...selected].sort((a, b) => a - b);
    const results: RenderedImage[] = [];
    try {
      for (let i = 0; i < indices.length; i += 1) {
        if (!aliveRef.current) break;
        const index = indices[i];
        const pageInfo = source.pages[index];
        const proxy = await source.doc.getPage(index + 1);
        const rotation = (((pageInfo.baseRotation % 360) + 360) % 360) || proxy.rotate || 0;
        const raster: RasterizedPage = await rasterizePage(proxy, {
          scale,
          rotation,
          type: mime,
          quality: format === "jpg" ? quality : undefined,
          background: "#ffffff",
        });
        if (!aliveRef.current) break;
        const pageNumber = index + 1;
        const image: RenderedImage = {
          pageNumber,
          name: `${baseName}-page-${String(pageNumber).padStart(String(source.numPages).length, "0")}.${ext}`,
          size: raster.blob.size,
          url: URL.createObjectURL(raster.blob),
          widthPx: raster.widthPx,
          heightPx: raster.heightPx,
          blob: raster.blob,
        };
        results.push(image);
        imagesRef.current = results.slice();
        setImages(results.slice());
        setProgress(Math.round(((i + 1) / indices.length) * 100));
        // Yield to the UI thread between pages so progress stays responsive.
        await sleep(0);
      }
    } catch (err) {
      setError(describePdfError(err).message);
    }
    if (aliveRef.current) {
      setRunning(false);
      setProgress(0);
    }
  };

  const downloadAll = async () => {
    if (!images || images.length === 0) return;
    setDownloadingAll(true);
    for (const image of images) {
      downloadBlob(image.blob, image.name);
      await sleep(300);
    }
    setDownloadingAll(false);
  };

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <div className="space-y-5">
        <ToolCard>
          <StepHeading step={1} title={`Choose pages and ${label} quality`} hint={selected.size > 0 ? `${selected.size} of ${source.numPages} selected` : "Select at least one page"} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Resolution" htmlFor="p2i-scale" hint="Higher resolution means sharper text and larger files.">
              <Select
                id="p2i-scale"
                value={scaleValue}
                onChange={(event) => {
                  setScaleValue(event.target.value);
                  setImages(null);
                }}
                data-testid="p2i-scale"
              >
                {SCALE_OPTIONS[format].map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
            {format === "jpg" ? (
              <Field label={`JPEG quality · ${Math.round(quality * 100)}%`} htmlFor="p2i-quality" hint="JPG uses smaller files; PNG is lossless and sharper for text.">
                <input
                  id="p2i-quality"
                  type="range"
                  min={0.5}
                  max={1}
                  step={0.02}
                  value={quality}
                  onChange={(event) => {
                    setQuality(parseFloat(event.target.value));
                    setImages(null);
                  }}
                  className="editor-range"
                  data-testid="p2i-quality"
                />
              </Field>
            ) : (
              <div className="rounded-xl bg-surface px-4 py-3 text-[13px] leading-relaxed text-slate-700">
                PNG is lossless, so text and line art stay crisp. Transparent areas are flattened onto white.
              </div>
            )}
          </div>

          <div className="mt-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setSelected(new Set(source.pages.map((_, i) => i)))}>
                Select all
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelected(new Set());
                  setImages(null);
                }}
                disabled={selected.size === 0}
              >
                Clear selection
              </Button>
            </div>
            <PagePicker
              doc={source.doc}
              pages={source.pages}
              selected={selected}
              onToggle={(index) => {
                toggle(index);
                setImages(null);
              }}
              ariaLabel={(index, isSelected) => `Page ${index + 1}${isSelected ? ", selected for conversion" : ""}`}
            />
          </div>
        </ToolCard>

        <ToolCard>
          <StepHeading step={2} title={`Convert to ${label}`} />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              onClick={() => void convert()}
              loading={running}
              disabled={selected.size === 0}
              leftIcon={<Images aria-hidden className="size-5" />}
              data-testid="p2i-submit"
            >
              {running ? "Converting…" : `Convert ${selected.size} ${selected.size === 1 ? "page" : "pages"} to ${label}`}
            </Button>
            {images && images.length > 0 ? (
              <Button
                variant="secondary"
                size="lg"
                onClick={() => void downloadAll()}
                loading={downloadingAll}
                leftIcon={<Download aria-hidden className="size-4" />}
                data-testid="p2i-download-all"
              >
                Download all ({images.length})
              </Button>
            ) : null}
          </div>
          {running ? <ProgressBar value={progress} label={`Rendering pages to ${label}`} className="mt-4" /> : null}
          <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
          {images && images.length > 0 ? (
            <div className="mt-5 animate-fade-in">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">
                  {images.length} {label} {images.length === 1 ? "image" : "images"} ready
                </h3>
                <p className="text-xs text-muted">Large batches may download separately — allow multiple downloads if your browser asks.</p>
              </div>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" data-testid="p2i-results">
                {images.map((image) => (
                  <li key={image.pageNumber} className="overflow-hidden rounded-xl border border-line bg-white shadow-sm" data-testid={`p2i-result-${image.pageNumber}`}>
                    <div className="checkerboard flex aspect-[3/4] items-center justify-center overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={image.url} alt={`Page ${image.pageNumber} converted to ${label}`} className="h-full w-full object-contain" />
                    </div>
                    <div className="space-y-2 border-t border-line p-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-ink" title={image.name}>
                          Page {image.pageNumber}
                        </p>
                        <p className="text-[11px] text-muted">
                          {image.widthPx} × {image.heightPx} px · {formatBytes(image.size)}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        onClick={() => downloadBlob(image.blob, image.name)}
                        leftIcon={<Download aria-hidden className="size-3.5" />}
                        aria-label={`Download page ${image.pageNumber} as ${label}`}
                        data-testid={`p2i-download-${image.pageNumber}`}
                      >
                        Download {label}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </ToolCard>
      </div>
      <p className={cn("mt-4 flex items-center gap-2 text-xs text-muted")}>
        <FileImage aria-hidden className="size-4 shrink-0 text-primary" />
        Each page is rendered as {format === "jpg" ? "JPEG" : "PNG"} and downloaded individually — no archive is created.
      </p>
    </>
  );
}
