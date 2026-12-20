"use client";

import { useState } from "react";
import { RotateCcw, RotateCw } from "lucide-react";
import type { RotationQuarter } from "@/types/editor";
import { downloadBytes, normalizeRotation, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { PagePicker, TileActionButton } from "./page-picker";
import { ResultPanel, SinglePdfPicker, SourceHeader } from "./parts";
import { ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

export function RotateTool() {
  const pdf = useSinglePdf();
  if (!pdf.source) {
    return (
      <SinglePdfPicker
        pdf={pdf}
        title="Select the PDF to rotate"
        description="Drop it here or click to browse. Rotate individual pages, several pages or the whole document."
      />
    );
  }
  return <RotateWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />;
}

function RotateWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [rotations, setRotations] = useState<Record<number, RotationQuarter>>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Uint8Array | null>(null);

  const rotatedCount = Object.values(rotations).filter((q) => q !== 0).length;

  const rotateOne = (index: number, delta: 90 | -90) => {
    setRotations((prev) => ({ ...prev, [index]: normalizeRotation((prev[index] ?? 0) + delta) }));
    setResult(null);
    setError(null);
  };

  const rotateSelection = (delta: 90 | -90) => {
    if (selected.size === 0) return;
    setRotations((prev) => {
      const next = { ...prev };
      for (const index of selected) next[index] = normalizeRotation((next[index] ?? 0) + delta);
      return next;
    });
    setResult(null);
    setError(null);
  };

  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(source.pages.map((_, i) => i)));
  const clearSelection = () => setSelected(new Set());

  const resetRotations = () => {
    setRotations({});
    setResult(null);
    setError(null);
  };

  const apply = async () => {
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const groups = new Map<number, number[]>();
      for (const [key, quarter] of Object.entries(rotations)) {
        if (!quarter) continue;
        const list = groups.get(quarter) ?? [];
        list.push(parseInt(key, 10));
        groups.set(quarter, list);
      }
      if (groups.size === 0) throw new Error("Rotate at least one page first.");
      let bytes = source.bytes;
      for (const [quarter, indices] of groups) {
        const output = await runPdfTask("rotate", {
          bytes,
          password: source.password,
          delta: quarter,
          pageIndices: indices.sort((a, b) => a - b),
        });
        bytes = output.bytes;
      }
      setResult(bytes);
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setRunning(false);
  };

  const outputName = `${sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document")}-rotated.pdf`;

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <ToolCard>
        <StepHeading
          step={1}
          title="Rotate pages"
          hint={rotatedCount > 0 ? `${rotatedCount} ${rotatedCount === 1 ? "page" : "pages"} rotated` : "Click the arrows on a page, or select pages to rotate together"}
        />
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={selectAll}>
            Select all
          </Button>
          <Button variant="ghost" size="sm" onClick={clearSelection} disabled={selected.size === 0}>
            Clear selection
          </Button>
          <span className="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden />
          <Button variant="secondary" size="sm" disabled={selected.size === 0} onClick={() => rotateSelection(-90)} leftIcon={<RotateCcw aria-hidden className="size-3.5" />} data-testid="rotate-selected-left">
            Rotate selected left
          </Button>
          <Button variant="secondary" size="sm" disabled={selected.size === 0} onClick={() => rotateSelection(90)} leftIcon={<RotateCw aria-hidden className="size-3.5" />} data-testid="rotate-selected-right">
            Rotate selected right
          </Button>
          <Button variant="ghost" size="sm" onClick={resetRotations} disabled={rotatedCount === 0} className="ml-auto">
            Reset rotations
          </Button>
        </div>
        <PagePicker
          doc={source.doc}
          pages={source.pages}
          selected={selected}
          onToggle={toggle}
          rotations={rotations}
          actions={(index) => (
            <>
              <TileActionButton label={`Rotate page ${index + 1} left`} onClick={() => rotateOne(index, -90)} testId={`rotate-left-${index + 1}`}>
                <RotateCcw aria-hidden className="size-4" />
              </TileActionButton>
              <TileActionButton label={`Rotate page ${index + 1} right`} onClick={() => rotateOne(index, 90)} testId={`rotate-right-${index + 1}`} tone="primary">
                <RotateCw aria-hidden className="size-4" />
              </TileActionButton>
            </>
          )}
        />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={() => void apply()} loading={running} disabled={rotatedCount === 0} leftIcon={<RotateCw aria-hidden className="size-5" />} data-testid="rotate-submit">
            {running ? "Rotating…" : rotatedCount > 0 ? `Apply rotation to ${rotatedCount} ${rotatedCount === 1 ? "page" : "pages"}` : "Rotate PDF"}
          </Button>
          {rotatedCount === 0 ? <span className="text-sm text-muted">Rotate at least one page to continue.</span> : null}
        </div>
        <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
      </ToolCard>

      {result ? (
        <ResultPanel
          title="Your rotated PDF is ready"
          description="Rotation is stored in the PDF page data without touching the page content."
          fileName={outputName}
          fileSize={result.byteLength}
          onDownload={() => downloadBytes(result, outputName)}
          downloadLabel="Download rotated PDF"
        />
      ) : null}
    </>
  );
}
