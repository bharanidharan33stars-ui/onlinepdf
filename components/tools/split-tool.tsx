"use client";

import { useMemo, useState } from "react";
import { Download, FileText, Scissors } from "lucide-react";
import type { SplitOutput, SplitRange } from "@/types/pdf";
import { sanitizeFilename, downloadBytes, formatBytes, sleep } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Segmented } from "@/components/ui/segmented";
import { PasswordPanel, ToolDropzone, ToolError } from "./tool-ui";
import { SourceHeader } from "./parts";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

type SplitMode = "ranges" | "every" | "single";

function defaultRanges(numPages: number): string {
  if (numPages <= 1) return "1";
  const half = Math.ceil(numPages / 2);
  return `1-${half}, ${half + 1}-${numPages}`;
}

function parseRanges(input: string, numPages: number): { ranges: SplitRange[]; error: string | null } {
  const tokens = input
    .split(/[,\n;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return { ranges: [], error: "Enter at least one page range, for example 1-3, 4-6." };
  const ranges: SplitRange[] = [];
  for (const token of tokens) {
    const range = /^(\d+)\s*[-–]\s*(\d+)$/.exec(token);
    const single = /^\d+$/.exec(token);
    if (range) {
      const a = parseInt(range[1], 10);
      const b = parseInt(range[2], 10);
      if (a < 1 || b < 1 || a > numPages || b > numPages) {
        return { ranges: [], error: `Range "${token}" is outside this document (1–${numPages}).` };
      }
      if (a > b) return { ranges: [], error: `Range "${token}" is reversed. Use ${b}-${a} instead.` };
      ranges.push({ from: a, to: b });
    } else if (single) {
      const page = parseInt(token, 10);
      if (page < 1 || page > numPages) return { ranges: [], error: `Page ${page} does not exist (this PDF has ${numPages} pages).` };
      ranges.push({ from: page, to: page });
    } else {
      return { ranges: [], error: `"${token}" is not a valid range. Use formats like 1-3, 5 or 7-9.` };
    }
  }
  if (ranges.length > 200) return { ranges: [], error: "Too many split parts (maximum 200)." };
  return { ranges, error: null };
}

export function SplitTool() {
  const pdf = useSinglePdf();
  return (
    <div className="space-y-5">
      {!pdf.source ? (
        <ToolCard>
          <StepHeading step={1} title="Select the PDF to split" />
          {pdf.passwordPrompt ? (
            <PasswordPanel
              fileName={pdf.passwordPrompt.file.name}
              message={pdf.passwordPrompt.message}
              wrong={pdf.passwordPrompt.wrong}
              busy={pdf.loading}
              busyLabel={pdf.stage ?? "Unlocking…"}
              onSubmit={pdf.submitPassword}
              onCancel={pdf.cancelPassword}
            />
          ) : (
            <ToolDropzone
              accept="pdf"
              onFiles={pdf.handleFiles}
              busy={pdf.loading}
              busyLabel={pdf.stage ?? "Opening PDF…"}
              title="Select your PDF file"
              description="Drop it here or click to browse. Password-protected PDFs are supported."
              testId="tool-dropzone"
            />
          )}
          <ToolError message={pdf.error} onDismiss={() => pdf.setError(null)} className="mt-4" />
        </ToolCard>
      ) : (
        <SplitWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />
      )}
    </div>
  );
}

function SplitWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [mode, setMode] = useState<SplitMode>("ranges");
  const [rangesText, setRangesText] = useState(() => defaultRanges(source.numPages));
  const [everyN, setEveryN] = useState("2");
  const [running, setRunning] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<SplitOutput[] | null>(null);

  const preview = useMemo(() => {
    if (mode === "ranges") return parseRanges(rangesText, source.numPages);
    if (mode === "single") {
      return {
        ranges: Array.from({ length: source.numPages }, (_, i) => ({ from: i + 1, to: i + 1 })),
        error: null as string | null,
      };
    }
    const n = parseInt(everyN, 10);
    if (!Number.isFinite(n) || n < 1) return { ranges: [], error: "Enter a number of pages between 1 and the page count." };
    if (n > source.numPages) return { ranges: [], error: `This PDF only has ${source.numPages} pages — choose a smaller number.` };
    const ranges: SplitRange[] = [];
    for (let start = 1; start <= source.numPages; start += n) {
      ranges.push({ from: start, to: Math.min(source.numPages, start + n - 1) });
    }
    return { ranges, error: null };
  }, [everyN, mode, rangesText, source.numPages]);

  const split = async () => {
    setError(null);
    setOutputs(null);
    const parsed = mode === "ranges" ? parseRanges(rangesText, source.numPages) : preview;
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setRunning(true);
    try {
      const baseName = sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document");
      const result = await runPdfTask("split", {
        bytes: source.bytes,
        password: source.password,
        ranges: parsed.ranges,
        baseName,
      });
      setOutputs(result.outputs);
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setRunning(false);
  };

  const downloadAll = async () => {
    if (!outputs) return;
    setDownloadingAll(true);
    for (const output of outputs) {
      downloadBytes(output.bytes, output.name);
      await sleep(300);
    }
    setDownloadingAll(false);
  };

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <ToolCard>
        <StepHeading step={1} title="How should it be split?" />
        <Segmented
          ariaLabel="Split method"
          value={mode}
          onChange={(value) => {
            setMode(value);
            setOutputs(null);
            setError(null);
          }}
          options={[
            { value: "ranges", label: "Page ranges" },
            { value: "every", label: "Every N pages" },
            { value: "single", label: "Single pages" },
          ]}
        />
        <div className="mt-4">
          {mode === "ranges" ? (
            <Field
              label="Page ranges"
              htmlFor="split-ranges"
              hint="Each comma-separated range becomes its own PDF. Example: 1-3, 4-8, 9."
              error={rangesText.trim() ? preview.error : undefined}
            >
              <Input
                id="split-ranges"
                value={rangesText}
                onChange={(event) => {
                  setRangesText(event.target.value);
                  setOutputs(null);
                }}
                placeholder="e.g. 1-3, 4-8"
                inputMode="numeric"
                data-testid="split-ranges"
              />
            </Field>
          ) : null}
          {mode === "every" ? (
            <Field label="Pages per file" htmlFor="split-every" hint={`Creates a new PDF after every N pages (document has ${source.numPages} pages).`} error={preview.error ?? undefined}>
              <Input
                id="split-every"
                type="number"
                min={1}
                max={source.numPages}
                value={everyN}
                onChange={(event) => {
                  setEveryN(event.target.value);
                  setOutputs(null);
                }}
                className="max-w-32"
                data-testid="split-every"
              />
            </Field>
          ) : null}
          {mode === "single" ? (
            <p className="rounded-xl bg-surface px-4 py-3 text-sm leading-relaxed text-muted">
              Each of the {source.numPages} pages will be saved as a separate PDF file.
            </p>
          ) : null}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button
            size="lg"
            onClick={() => void split()}
            loading={running}
            disabled={!!preview.error || running}
            leftIcon={<Scissors aria-hidden className="size-5" />}
            data-testid="split-submit"
          >
            {running ? "Splitting…" : preview.error ? "Split PDF" : `Split into ${preview.ranges.length} ${preview.ranges.length === 1 ? "file" : "files"}`}
          </Button>
          {!preview.error ? (
            <span className="text-sm text-muted">
              {preview.ranges
                .slice(0, 4)
                .map((r) => (r.from === r.to ? `p. ${r.from}` : `pp. ${r.from}–${r.to}`))
                .join(" · ")}
              {preview.ranges.length > 4 ? ` · +${preview.ranges.length - 4} more` : ""}
            </span>
          ) : null}
        </div>
        <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
      </ToolCard>

      {outputs ? (
        <ToolCard className="animate-slide-up border-emerald-200 bg-emerald-50/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-ink">
                {outputs.length} {outputs.length === 1 ? "file" : "files"} ready
              </h3>
              <p className="mt-0.5 text-sm text-muted">Download each part below, or save them all at once.</p>
            </div>
            <Button onClick={() => void downloadAll()} loading={downloadingAll} leftIcon={<Download aria-hidden className="size-4" />} data-testid="split-download-all">
              Download all
            </Button>
          </div>
          <ul className="mt-4 space-y-2" data-testid="split-outputs">
            {outputs.map((output, index) => (
              <li key={`${output.name}-${index}`} className="flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5 shadow-sm">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <FileText aria-hidden className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink" title={output.name}>
                    {output.name}
                  </p>
                  <p className="text-xs text-muted">
                    {output.pageCount} {output.pageCount === 1 ? "page" : "pages"} · {formatBytes(output.bytes.byteLength)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadBytes(output.bytes, output.name)}
                  leftIcon={<Download aria-hidden className="size-3.5" />}
                  data-testid={`split-download-${index}`}
                >
                  Download
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Files are downloaded separately. If your browser asks to allow multiple downloads, choose “Allow”.</p>
        </ToolCard>
      ) : null}
    </>
  );
}
