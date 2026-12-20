"use client";

import { useMemo, useState } from "react";
import { Stamp } from "lucide-react";
import type { WatermarkSettings } from "@/types/pdf";
import { cn, downloadBytes, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { Field, Input, Switch } from "@/components/ui/form";
import { ColorField, Segmented } from "@/components/ui/segmented";
import { PagePicker } from "./page-picker";
import { MiniPagePreview, infoDisplaySize } from "./mini-preview";
import { ResultPanel, SinglePdfPicker, SourceHeader } from "./parts";
import { ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

const WATERMARK_SWATCHES = ["#000000", "#475569", "#94A3B8", "#DC2626", "#EA580C", "#16A34A", "#2563EB", "#1E40AF", "#7C3AED", "#DB2777", "#0D9488", "#FFFFFF", "#F59E0B", "#FDE047"] as const;

const POSITION_PRESETS: { label: string; x: number; y: number }[] = [
  { label: "Center", x: 0.5, y: 0.5 },
  { label: "Top left", x: 0.25, y: 0.25 },
  { label: "Top right", x: 0.75, y: 0.25 },
  { label: "Bottom left", x: 0.25, y: 0.75 },
  { label: "Bottom right", x: 0.75, y: 0.75 },
];

const ROTATION_PRESETS = [
  { label: "Diagonal ↗", value: -45 },
  { label: "Diagonal ↘", value: 45 },
  { label: "Horizontal", value: 0 },
  { label: "Vertical", value: 90 },
];

export function WatermarkTool() {
  const pdf = useSinglePdf();
  if (!pdf.source) {
    return (
      <SinglePdfPicker
        pdf={pdf}
        title="Select the PDF to watermark"
        description="Drop it here or click to browse. Add a diagonal, horizontal or tiled text watermark."
      />
    );
  }
  return <WatermarkWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />;
}

function WatermarkWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [text, setText] = useState("CONFIDENTIAL");
  const [fontSize, setFontSize] = useState(56);
  const [color, setColor] = useState("#DC2626");
  const [opacity, setOpacity] = useState(0.2);
  const [rotation, setRotation] = useState(-45);
  const [x, setX] = useState(0.5);
  const [y, setY] = useState(0.5);
  const [tile, setTile] = useState(false);
  const [bold, setBold] = useState(true);
  const [scope, setScope] = useState<"all" | "selected">("all");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Uint8Array | null>(null);

  const pages = useMemo(() => (scope === "all" ? "all" : [...selected].sort((a, b) => a - b).map((i) => i + 1)), [scope, selected]);
  const pageCount = scope === "all" ? source.numPages : selected.size;

  const settings: WatermarkSettings = { text, fontSize, color, opacity, rotation, x, y, tile, bold, pages };
  const firstPage = source.pages[0];
  const display = firstPage ? infoDisplaySize(firstPage) : { width: 595, height: 842, rotation: 0 };

  const apply = async () => {
    setError(null);
    setResult(null);
    if (!text.trim()) {
      setError("Enter the watermark text.");
      return;
    }
    if (scope === "selected" && selected.size === 0) {
      setError("Select at least one page for the watermark, or choose “All pages”.");
      return;
    }
    setRunning(true);
    try {
      const output = await runPdfTask("watermark", { bytes: source.bytes, password: source.password, settings });
      setResult(output.bytes);
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setRunning(false);
  };

  const outputName = `${sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document")}-watermarked.pdf`;

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
        <ToolCard>
          <StepHeading step={1} title="Design your watermark" />
          <Field label="Watermark text" htmlFor="wm-text" hint="Keep it short for the best look — e.g. DRAFT, CONFIDENTIAL or your company name.">
            <Input
              id="wm-text"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setResult(null);
              }}
              maxLength={80}
              placeholder="CONFIDENTIAL"
              data-testid="watermark-text"
            />
          </Field>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={`Font size · ${fontSize} pt`} htmlFor="wm-size">
              <input id="wm-size" type="range" min={12} max={160} step={2} value={fontSize} onChange={(event) => setFontSize(parseInt(event.target.value, 10))} className="editor-range" />
            </Field>
            <Field label={`Opacity · ${Math.round(opacity * 100)}%`} htmlFor="wm-opacity" hint="Lower opacity keeps the text underneath readable.">
              <input id="wm-opacity" type="range" min={0.05} max={1} step={0.05} value={opacity} onChange={(event) => setOpacity(parseFloat(event.target.value))} className="editor-range" />
            </Field>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-[13px] font-medium text-ink">Angle</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Watermark angle">
              {ROTATION_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  role="radio"
                  aria-checked={rotation === preset.value}
                  onClick={() => setRotation(preset.value)}
                  className={cn(
                    "h-8 rounded-lg border px-3 text-xs font-medium transition-colors",
                    rotation === preset.value ? "border-primary bg-primary-soft text-primary" : "border-line bg-white text-muted hover:border-blue-200 hover:text-ink",
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-[13px] font-medium text-ink">Color</p>
            <ColorField
              value={color}
              onChange={(value) => {
                setColor(value);
                setResult(null);
              }}
              swatches={WATERMARK_SWATCHES}
              label="Watermark color"
              className="max-w-[260px]"
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-4">
            <label className="flex items-center gap-2.5 text-sm text-ink">
              <Switch checked={bold} onChange={setBold} label="Bold watermark" />
              Bold
            </label>
            <label className="flex items-center gap-2.5 text-sm text-ink">
              <Switch checked={tile} onChange={(value) => { setTile(value); setResult(null); }} label="Tile watermark across the page" />
              Tile across the page
            </label>
          </div>

          <div className={cn("mt-4", tile && "pointer-events-none opacity-40")}>
            <p className="mb-2 text-[13px] font-medium text-ink">Position {tile ? "(used as tile spacing is ignored when tiling)" : ""}</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Watermark position">
              {POSITION_PRESETS.map((preset) => {
                const active = Math.abs(x - preset.x) < 0.001 && Math.abs(y - preset.y) < 0.001;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={tile}
                    onClick={() => {
                      setX(preset.x);
                      setY(preset.y);
                      setResult(null);
                    }}
                    className={cn(
                      "h-8 rounded-lg border px-3 text-xs font-medium transition-colors disabled:cursor-not-allowed",
                      active ? "border-primary bg-primary-soft text-primary" : "border-line bg-white text-muted hover:border-blue-200 hover:text-ink",
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 border-t border-line pt-5">
            <StepHeading step={2} title="Choose pages" hint={pageCount > 0 ? `${pageCount} ${pageCount === 1 ? "page" : "pages"}` : "Select pages below"} />
            <Segmented
              ariaLabel="Pages to watermark"
              value={scope}
              onChange={(value) => {
                setScope(value);
                setResult(null);
              }}
              options={[
                { value: "all", label: `All pages (${source.numPages})` },
                { value: "selected", label: "Selected pages" },
              ]}
            />
            {scope === "selected" ? (
              <div className="mt-4">
                <div className="mb-3 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setSelected(new Set(source.pages.map((_, i) => i)))}>
                    Select all
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())} disabled={selected.size === 0}>
                    Clear
                  </Button>
                </div>
                <PagePicker
                  doc={source.doc}
                  pages={source.pages}
                  selected={selected}
                  onToggle={(index) => {
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (next.has(index)) next.delete(index);
                      else next.add(index);
                      return next;
                    });
                    setResult(null);
                  }}
                  ariaLabel={(index, isSelected) => `Page ${index + 1}${isSelected ? ", will be watermarked" : ""}`}
                />
              </div>
            ) : null}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={() => void apply()} loading={running} leftIcon={<Stamp aria-hidden className="size-5" />} data-testid="watermark-submit">
              {running ? "Adding watermark…" : "Add watermark"}
            </Button>
            {pageCount === 0 ? <span className="text-sm text-muted">Select at least one page.</span> : null}
          </div>
          <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
        </ToolCard>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Live preview</p>
            <MiniPagePreview doc={source.doc} pageNumber={1} page={source.pages[0]} label="Watermark preview">
              {!tile && text.trim() ? (
                <span
                  className="absolute whitespace-nowrap"
                  style={{
                    left: `${x * 100}%`,
                    top: `${y * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
                    color,
                    opacity,
                    fontWeight: bold ? 700 : 400,
                    fontSize: `calc(${fontSize} / ${display.width} * 100cqw)`,
                    lineHeight: 1,
                    fontFamily: '"Inter", "Segoe UI", Arial, sans-serif',
                  }}
                >
                  {text}
                </span>
              ) : null}
            </MiniPagePreview>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              {tile
                ? "The watermark is repeated diagonally across each selected page."
                : `Shown on page 1 at ${Math.round(x * 100)}% / ${Math.round(y * 100)}% with a ${rotation}° angle.`}{" "}
              The watermark is drawn as real text on top of the page.
            </p>
          </div>
        </div>
      </div>

      {result ? (
        <ResultPanel
          title="Watermark added"
          description={`Stamped “${text.trim()}” on ${pageCount} ${pageCount === 1 ? "page" : "pages"}.`}
          fileName={outputName}
          fileSize={result.byteLength}
          onDownload={() => downloadBytes(result, outputName)}
          downloadLabel="Download watermarked PDF"
        />
      ) : null}
    </>
  );
}
