"use client";

import { useState } from "react";
import { FileOutput } from "lucide-react";
import { downloadBytes, formatPageSelection, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { PagePicker } from "./page-picker";
import { ResultPanel, SinglePdfPicker, SourceHeader } from "./parts";
import { ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

export function ExtractPagesTool() {
  const pdf = useSinglePdf();
  if (!pdf.source) {
    return (
      <SinglePdfPicker
        pdf={pdf}
        title="Select the PDF to extract pages from"
        description="Drop it here or click to browse. Then pick the pages you want in the new document."
      />
    );
  }
  return <ExtractWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />;
}

function ExtractWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Uint8Array | null>(null);

  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
    setResult(null);
  };

  const extract = async () => {
    setError(null);
    setResult(null);
    if (selected.size === 0) {
      setError("Select at least one page to extract.");
      return;
    }
    setRunning(true);
    try {
      const indices = [...selected].sort((a, b) => a - b);
      const output = await runPdfTask("extract", { bytes: source.bytes, password: source.password, pageIndices: indices });
      setResult(output.bytes);
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setRunning(false);
  };

  const outputName = `${sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document")}-extracted.pdf`;

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <ToolCard>
        <StepHeading
          step={1}
          title="Select the pages to keep"
          hint={
            selected.size > 0
              ? `${selected.size} ${selected.size === 1 ? "page" : "pages"} selected · ${formatPageSelection([...selected].map((i) => i + 1))}`
              : "Click the pages you want in the new PDF"
          }
        />
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setSelected(new Set(source.pages.map((_, i) => i)))}>
            Select all
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSelected(new Set());
              setResult(null);
            }}
            disabled={selected.size === 0}
          >
            Clear selection
          </Button>
        </div>
        <PagePicker doc={source.doc} pages={source.pages} selected={selected} onToggle={toggle} ariaLabel={(index, isSelected) => `Page ${index + 1}${isSelected ? ", selected to keep" : ""}`} />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={() => void extract()} loading={running} disabled={selected.size === 0} leftIcon={<FileOutput aria-hidden className="size-5" />} data-testid="extract-submit">
            {running
              ? "Extracting…"
              : selected.size > 0
                ? `Extract ${selected.size} ${selected.size === 1 ? "page" : "pages"}`
                : "Extract selected pages"}
          </Button>
          {selected.size === 0 ? <span className="text-sm text-muted">Pages are saved in their original order.</span> : null}
        </div>
        <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
      </ToolCard>

      {result ? (
        <ResultPanel
          title="Your new PDF is ready"
          description={`Extracted ${selected.size} ${selected.size === 1 ? "page" : "pages"} (${formatPageSelection([...selected].sort((a, b) => a - b).map((i) => i + 1))}) into a new document. Your original file is unchanged.`}
          fileName={outputName}
          fileSize={result.byteLength}
          meta={`${selected.size} ${selected.size === 1 ? "page" : "pages"}`}
          onDownload={() => downloadBytes(result, outputName)}
          downloadLabel="Download extracted PDF"
        />
      ) : null}
    </>
  );
}
