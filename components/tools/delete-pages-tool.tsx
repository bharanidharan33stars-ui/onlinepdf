"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { downloadBytes, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { PagePicker } from "./page-picker";
import { ResultPanel, SinglePdfPicker, SourceHeader } from "./parts";
import { ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

export function DeletePagesTool() {
  const pdf = useSinglePdf();
  if (!pdf.source) {
    return (
      <SinglePdfPicker
        pdf={pdf}
        title="Select the PDF to edit"
        description="Drop it here or click to browse. Then click the pages you want to remove."
      />
    );
  }
  return <DeleteWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />;
}

function DeleteWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Uint8Array | null>(null);

  const allSelected = selected.size >= source.numPages && source.numPages > 0;
  const remaining = source.numPages - selected.size;

  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
    setResult(null);
  };

  const removeSelected = async () => {
    setError(null);
    setResult(null);
    if (selected.size === 0) {
      setError("Select at least one page to delete.");
      return;
    }
    if (allSelected) {
      setError("You cannot delete every page. At least one page must remain.");
      return;
    }
    setRunning(true);
    try {
      const output = await runPdfTask("delete-pages", {
        bytes: source.bytes,
        password: source.password,
        pageIndices: [...selected].sort((a, b) => a - b),
      });
      setResult(output.bytes);
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setRunning(false);
  };

  const outputName = `${sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document")}-pages-removed.pdf`;

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <ToolCard>
        <StepHeading
          step={1}
          title="Select the pages to delete"
          hint={selected.size > 0 ? `${selected.size} selected · ${remaining} will remain` : "Click a page to mark it for removal"}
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
        <PagePicker
          doc={source.doc}
          pages={source.pages}
          selected={selected}
          onToggle={toggle}
          ariaLabel={(index, isSelected) => `Page ${index + 1}${isSelected ? ", marked for deletion" : ""}`}
        />
        {allSelected ? (
          <Alert tone="warning" className="mt-4" title="At least one page must remain">
            You have selected every page. Deselect at least one page to keep it in the document.
          </Alert>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            size="lg"
            variant="danger"
            onClick={() => void removeSelected()}
            loading={running}
            disabled={selected.size === 0 || allSelected}
            leftIcon={<Trash2 aria-hidden className="size-5" />}
            data-testid="delete-submit"
          >
            {running ? "Deleting pages…" : selected.size > 0 ? `Delete ${selected.size} ${selected.size === 1 ? "page" : "pages"}` : "Delete selected pages"}
          </Button>
          {selected.size === 0 ? <span className="text-sm text-muted">Select the pages you no longer need.</span> : null}
        </div>
        <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
      </ToolCard>

      {result ? (
        <ResultPanel
          title="Pages deleted"
          description={`The new PDF has ${remaining} ${remaining === 1 ? "page" : "pages"}. The remaining pages keep their original size, rotation and order.`}
          fileName={outputName}
          fileSize={result.byteLength}
          meta={`${remaining} ${remaining === 1 ? "page" : "pages"}`}
          onDownload={() => downloadBytes(result, outputName)}
          downloadLabel="Download PDF"
          extra={
            <Button
              variant="secondary"
              onClick={() => {
                setResult(null);
                setSelected(new Set());
              }}
            >
              Delete more pages
            </Button>
          }
        />
      ) : null}
    </>
  );
}
