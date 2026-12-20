"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpDown, FlipVertical2 } from "lucide-react";
import { downloadBytes, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { PagePicker, TileActionButton } from "./page-picker";
import { ResultPanel, SinglePdfPicker, SourceHeader } from "./parts";
import { ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

export function ReorderPagesTool() {
  const pdf = useSinglePdf();
  if (!pdf.source) {
    return (
      <SinglePdfPicker
        pdf={pdf}
        title="Select the PDF to rearrange"
        description="Drop it here or click to browse. Then drag pages or use the arrows to set a new order."
      />
    );
  }
  return <ReorderWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />;
}

function ReorderWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [order, setOrder] = useState<number[]>(() => source.pages.map((_, i) => i));
  const dragIndexRef = useRef<number | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Uint8Array | null>(null);

  const changed = order.some((value, position) => value !== position);

  const move = (sourceIndex: number, direction: -1 | 1) => {
    setOrder((prev) => {
      const from = prev.indexOf(sourceIndex);
      const to = from + direction;
      if (from < 0 || to < 0 || to >= prev.length) return prev;
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setResult(null);
  };

  const dropOn = (targetSourceIndex: number) => {
    const fromSourceIndex = dragIndexRef.current;
    dragIndexRef.current = null;
    if (fromSourceIndex === null || fromSourceIndex === targetSourceIndex) return;
    setOrder((prev) => {
      const from = prev.indexOf(fromSourceIndex);
      const to = prev.indexOf(targetSourceIndex);
      if (from < 0 || to < 0) return prev;
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setResult(null);
  };

  const apply = async () => {
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const output = await runPdfTask("organize", { bytes: source.bytes, password: source.password, order });
      setResult(output.bytes);
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setRunning(false);
  };

  const outputName = `${sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document")}-reordered.pdf`;
  const selected = new Set<number>();

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <ToolCard>
        <StepHeading step={1} title="Arrange the pages in the new order" hint="Drag a page onto another, or use the arrows. Numbers show the new position." />
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setOrder((prev) => prev.slice().reverse());
              setResult(null);
            }}
            disabled={source.numPages < 2}
            leftIcon={<ArrowUpDown aria-hidden className="size-3.5" />}
            data-testid="reorder-reverse"
          >
            Reverse all pages
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setOrder(source.pages.map((_, i) => i));
              setResult(null);
            }}
            disabled={!changed}
            leftIcon={<FlipVertical2 aria-hidden className="size-3.5" />}
          >
            Reset order
          </Button>
          {changed ? <span className="ml-auto text-xs font-medium text-primary">Order changed</span> : null}
        </div>
        <PagePicker
          doc={source.doc}
          pages={source.pages}
          selected={selected}
          onToggle={() => undefined}
          labels={(index) => order.indexOf(index) + 1}
          drag={{ onDragStart: (index) => (dragIndexRef.current = index), onDropOn: dropOn }}
          ariaLabel={(index) => `Page ${index + 1}, currently in position ${order.indexOf(index) + 1}`}
          actions={(index) => {
            const position = order.indexOf(index);
            return (
              <>
                <TileActionButton label={`Move page ${index + 1} earlier`} disabled={position === 0} onClick={() => move(index, -1)} testId={`reorder-left-${index + 1}`}>
                  <ArrowLeft aria-hidden className="size-4" />
                </TileActionButton>
                <TileActionButton
                  label={`Move page ${index + 1} later`}
                  disabled={position === order.length - 1}
                  onClick={() => move(index, 1)}
                  testId={`reorder-right-${index + 1}`}
                  tone="primary"
                >
                  <ArrowRight aria-hidden className="size-4" />
                </TileActionButton>
              </>
            );
          }}
        />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={() => void apply()} loading={running} leftIcon={<ArrowUpDown aria-hidden className="size-5" />} data-testid="reorder-submit">
            {running ? "Saving new order…" : "Save new page order"}
          </Button>
          {!changed ? <span className="text-sm text-muted">The pages are still in their original order.</span> : null}
        </div>
        <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
      </ToolCard>

      {result ? (
        <ResultPanel
          title="Your reordered PDF is ready"
          description={`Pages are now in the order ${order.map((i) => i + 1).join(", ")}. Links and existing annotations travel with their page.`}
          fileName={outputName}
          fileSize={result.byteLength}
          onDownload={() => downloadBytes(result, outputName)}
          downloadLabel="Download reordered PDF"
        />
      ) : null}
    </>
  );
}
