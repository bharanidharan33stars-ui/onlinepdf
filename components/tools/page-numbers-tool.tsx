"use client";

import { useMemo, useState } from "react";
import { Hash } from "lucide-react";
import type { PageNumberSettings } from "@/types/pdf";
import { MAX_FONT_SIZE, MIN_FONT_SIZE } from "@/lib/config";
import { downloadBytes, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { ColorField, Segmented } from "@/components/ui/segmented";
import { PagePicker } from "./page-picker";
import { MiniPagePreview, infoDisplaySize } from "./mini-preview";
import { ResultPanel, SinglePdfPicker, SourceHeader } from "./parts";
import { ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

const POSITIONS: { value: PageNumberSettings["position"]; label: string }[] = [
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top center" },
  { value: "top-right", label: "Top right" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom center" },
  { value: "bottom-right", label: "Bottom right" },
];

const TEXT_SWATCHES = ["#000000", "#0F172A", "#475569", "#94A3B8", "#FFFFFF", "#DC2626", "#2563EB", "#16A34A", "#EA580C", "#7C3AED", "#DB2777", "#0D9488", "#1E40AF", "#F59E0B"] as const;

/** Mirrors formatPageNumberLabel from the worker module without importing pdf-lib here. */
function previewLabel(format: PageNumberSettings["format"], customText: string, n: number, total: number): string {
  const label = customText.trim() || "Page";
  switch (format) {
    case "n-of-total":
      return `${n} / ${total}`;
    case "page-n":
      return `${label} ${n}`;
    case "page-n-of-total":
      return `${label} ${n} of ${total}`;
    default:
      return `${n}`;
  }
}

export function PageNumbersTool() {
  const pdf = useSinglePdf();
  if (!pdf.source) {
    return (
      <SinglePdfPicker
        pdf={pdf}
        title="Select the PDF to number"
        description="Drop it here or click to browse. Choose the format, position and style of your page numbers."
      />
    );
  }
  return <PageNumbersWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />;
}

function PositionGrid({ value, onChange }: { value: PageNumberSettings["position"]; onChange: (value: PageNumberSettings["position"]) => void }) {
  return (
    <div role="radiogroup" aria-label="Page number position" className="grid w-full max-w-[220px] grid-cols-3 gap-1.5 rounded-xl border border-line bg-surface p-1.5">
      {[0, 1, 2].map((row) =>
        [0, 1, 2].map((col) => {
          if (row === 1) return <span key={`${row}-${col}`} className="aspect-[3/2] rounded-lg border border-dashed border-line/80" aria-hidden />;
          const pos = POSITIONS[(row / 2) * 3 + col];
          const active = value === pos.value;
          return (
            <button
              key={pos.value}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={pos.label}
              title={pos.label}
              onClick={() => onChange(pos.value)}
              data-testid={`position-${pos.value}`}
              className={`flex aspect-[3/2] items-center justify-center rounded-lg border transition-all ${
                active ? "border-primary bg-white shadow-sm ring-2 ring-primary/25" : "border-transparent bg-white/70 hover:border-blue-200 hover:bg-white"
              }`}
            >
              <span className={`h-1.5 rounded-full transition-all ${active ? "w-6 bg-primary" : "w-3.5 bg-slate-300"}`} />
            </button>
          );
        }),
      )}
    </div>
  );
}

function PageNumbersWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [format, setFormat] = useState<PageNumberSettings["format"]>("n");
  const [position, setPosition] = useState<PageNumberSettings["position"]>("bottom-center");
  const [fontSize, setFontSize] = useState(11);
  const [color, setColor] = useState("#0F172A");
  const [opacity, setOpacity] = useState(1);
  const [margin, setMargin] = useState(36);
  const [startNumber, setStartNumber] = useState(1);
  const [customText, setCustomText] = useState("Page");
  const [scope, setScope] = useState<"all" | "selected">("all");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Uint8Array | null>(null);

  const pageNumbers = useMemo(() => (scope === "all" ? "all" : [...selected].sort((a, b) => a - b).map((i) => i + 1)), [scope, selected]);
  const pageCount = scope === "all" ? source.numPages : selected.size;
  const total = Math.max(0, startNumber + pageCount - 1);

  const settings: PageNumberSettings = {
    format,
    position,
    fontSize,
    color,
    opacity,
    margin,
    startNumber,
    customText,
    pages: pageNumbers,
  };

  const sample = previewLabel(format, customText, startNumber, Math.max(startNumber, total));
  const firstPage = source.pages[0];
  const display = firstPage ? infoDisplaySize(firstPage) : { width: 595, height: 842, rotation: 0 };

  const previewStyle = (() => {
    const mx = (Math.min(margin, display.width * 0.35) / display.width) * 100;
    const my = (Math.min(margin, display.height * 0.35) / display.height) * 100;
    const top = position.startsWith("top");
    const vertical = top ? { top: `${my}%` } : { bottom: `${my}%` };
    if (position.endsWith("center")) return { left: "50%", transform: "translateX(-50%)", ...vertical };
    if (position.endsWith("left")) return { left: `${mx}%`, ...vertical };
    return { right: `${mx}%`, ...vertical };
  })();

  const apply = async () => {
    setError(null);
    setResult(null);
    if (scope === "selected" && selected.size === 0) {
      setError("Select at least one page to number, or choose “All pages”.");
      return;
    }
    setRunning(true);
    try {
      const output = await runPdfTask("page-numbers", { bytes: source.bytes, password: source.password, settings });
      setResult(output.bytes);
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setRunning(false);
  };

  const outputName = `${sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document")}-numbered.pdf`;

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
        <ToolCard>
          <StepHeading step={1} title="Design your page numbers" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Format" htmlFor="pn-format">
              <Select id="pn-format" value={format} onChange={(event) => setFormat(event.target.value as PageNumberSettings["format"])}>
                <option value="n">1, 2, 3…</option>
                <option value="n-of-total">1 / 10</option>
                <option value="page-n">Page 1</option>
                <option value="page-n-of-total">Page 1 of 10</option>
              </Select>
            </Field>
            {format === "page-n" || format === "page-n-of-total" ? (
              <Field label="Prefix text" htmlFor="pn-prefix" hint="Shown before the number.">
                <Input id="pn-prefix" value={customText} onChange={(event) => setCustomText(event.target.value)} maxLength={24} placeholder="Page" />
              </Field>
            ) : (
              <Field label="Position" htmlFor="pn-position">
                <Select id="pn-position" value={position} onChange={(event) => setPosition(event.target.value as PageNumberSettings["position"])}>
                  {POSITIONS.map((pos) => (
                    <option key={pos.value} value={pos.value}>
                      {pos.label}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>

          <div className="mt-4">
            <p className="mb-1.5 text-[13px] font-medium text-ink">Position</p>
            <PositionGrid value={position} onChange={setPosition} />
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={`Font size · ${fontSize} pt`} htmlFor="pn-size">
              <div className="flex items-center gap-2">
                <input id="pn-size" type="range" min={MIN_FONT_SIZE} max={48} step={1} value={fontSize} onChange={(event) => setFontSize(parseInt(event.target.value, 10))} className="editor-range" />
                <Input type="number" min={MIN_FONT_SIZE} max={MAX_FONT_SIZE} value={fontSize} onChange={(event) => setFontSize(Math.max(MIN_FONT_SIZE, Math.min(72, parseInt(event.target.value, 10) || MIN_FONT_SIZE)))} className="w-[72px] shrink-0 px-2 text-center" aria-label="Font size in points" />
              </div>
            </Field>
            <Field label={`Opacity · ${Math.round(opacity * 100)}%`} htmlFor="pn-opacity">
              <input id="pn-opacity" type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(event) => setOpacity(parseFloat(event.target.value))} className="editor-range" />
            </Field>
            <Field label={`Margin · ${margin} pt`} htmlFor="pn-margin" hint="Distance from the page edge.">
              <input id="pn-margin" type="range" min={12} max={90} step={2} value={margin} onChange={(event) => setMargin(parseInt(event.target.value, 10))} className="editor-range" />
            </Field>
            <Field label="Start numbering at" htmlFor="pn-start" hint="First numbered page gets this value.">
              <Input id="pn-start" type="number" min={0} max={99999} value={startNumber} onChange={(event) => setStartNumber(Math.max(0, Math.min(99999, parseInt(event.target.value, 10) || 0)))} />
            </Field>
          </div>

          <div className="mt-4">
            <p className="mb-2 text-[13px] font-medium text-ink">Color</p>
            <ColorField value={color} onChange={setColor} swatches={TEXT_SWATCHES} label="Text color" className="max-w-[260px]" />
          </div>

          <div className="mt-5 border-t border-line pt-5">
            <StepHeading step={2} title="Choose pages" hint={pageCount > 0 ? `${pageCount} numbered` : "Select pages below"} />
            <Segmented
              ariaLabel="Pages to number"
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
                  ariaLabel={(index, isSelected) => `Page ${index + 1}${isSelected ? ", will be numbered" : ""}`}
                />
              </div>
            ) : null}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button size="lg" onClick={() => void apply()} loading={running} leftIcon={<Hash aria-hidden className="size-5" />} data-testid="page-numbers-submit">
              {running ? "Adding page numbers…" : "Add page numbers"}
            </Button>
            {pageCount === 0 ? <span className="text-sm text-muted">Select at least one page.</span> : null}
          </div>
          <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
        </ToolCard>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Live preview</p>
            <MiniPagePreview doc={source.doc} pageNumber={1} page={source.pages[0]} label="Page number preview">
              <span
                className="absolute whitespace-nowrap"
                style={{
                  ...previewStyle,
                  color,
                  opacity,
                  fontWeight: 400,
                  fontSize: `calc(${fontSize} / ${display.width} * 100cqw)`,
                  lineHeight: 1,
                  fontFamily: '"Inter", "Segoe UI", Arial, sans-serif',
                }}
              >
                {sample}
              </span>
            </MiniPagePreview>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Sample on page {scope === "all" ? "1" : (Math.min(...(selected.size ? [...selected] : [0])) + 1)}: <span className="font-medium text-ink">{sample}</span>. Uses the embedded Inter font.
            </p>
          </div>
        </div>
      </div>

      {result ? (
        <ResultPanel
          title="Page numbers added"
          description={`Added numbers to ${pageCount} ${pageCount === 1 ? "page" : "pages"}, starting at ${startNumber}.`}
          fileName={outputName}
          fileSize={result.byteLength}
          onDownload={() => downloadBytes(result, outputName)}
          downloadLabel="Download numbered PDF"
        />
      ) : null}
    </>
  );
}
