"use client";

import { useState } from "react";
import { ArrowDown, FileArchive, Info, Minus } from "lucide-react";
import type { CompressResult, CompressSettings } from "@/types/pdf";
import { cn, downloadBytes, formatBytes, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select } from "@/components/ui/form";
import { Alert, ProgressBar } from "@/components/ui/feedback";
import { Segmented } from "@/components/ui/segmented";
import { PasswordPanel, ToolDropzone, ToolError } from "./tool-ui";
import { ResultPanel, SourceHeader } from "./parts";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

export function CompressTool() {
  const pdf = useSinglePdf();
  return (
    <div className="space-y-5">
      {!pdf.source ? (
        <ToolCard>
          <StepHeading step={1} title="Select the PDF to compress" />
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
              description="Drop it here or click to browse. Works best with scanned and image-heavy PDFs."
              testId="tool-dropzone"
            />
          )}
          <ToolError message={pdf.error} onDismiss={() => pdf.setError(null)} className="mt-4" />
        </ToolCard>
      ) : (
        <CompressWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />
      )}
    </div>
  );
}

function CompressWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [level, setLevel] = useState<CompressSettings["level"]>("light");
  const [imageQuality, setImageQuality] = useState(0.7);
  const [maxDimension, setMaxDimension] = useState(1600);
  const [removeMetadata, setRemoveMetadata] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompressResult | null>(null);

  const originalSize = source.bytes.byteLength;

  const compress = async () => {
    setRunning(true);
    setProgress(0);
    setStage("Preparing");
    setError(null);
    setResult(null);
    try {
      const output = await runPdfTask(
        "compress",
        {
          bytes: source.bytes,
          password: source.password,
          settings: { level, imageQuality, maxImageDimension: maxDimension, removeMetadata },
        },
        (p, s) => {
          setProgress(p);
          if (s) setStage(s);
        },
      );
      setResult(output);
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setRunning(false);
    setProgress(0);
    setStage(null);
  };

  const savedBytes = result ? result.originalSize - result.newSize : 0;
  const savedPercent = result && result.originalSize > 0 ? Math.round((savedBytes / result.originalSize) * 100) : 0;
  const outputName = `${sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document")}-compressed.pdf`;

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={originalSize} pageCount={source.numPages} onReset={onReset} />
      <ToolCard>
        <StepHeading step={1} title="Choose an optimization level" />
        <Segmented
          ariaLabel="Optimization level"
          value={level}
          onChange={(value) => {
            setLevel(value);
            setResult(null);
          }}
          options={[
            { value: "light", label: "Light — lossless" },
            { value: "strong", label: "Strong — smaller images" },
          ]}
        />
        <div className="mt-4 rounded-xl bg-surface px-4 py-3 text-[13px] leading-relaxed text-slate-700">
          {level === "light" ? (
            <>
              <strong className="font-semibold text-ink">Light optimization</strong> rewrites the PDF structure using compressed object streams and removes unused
              objects. Text, images and vectors stay untouched and fully lossless.
            </>
          ) : (
            <>
              <strong className="font-semibold text-ink">Strong optimization</strong> does everything Light does, and also re-encodes embedded JPEG images (photos and scans) at a
              lower quality and resolution when that makes them smaller. Text and vector graphics are never rasterized. Images may look slightly softer.
            </>
          )}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {level === "strong" ? (
            <>
              <Field label={`Image quality · ${Math.round(imageQuality * 100)}%`} htmlFor="compress-quality" hint="Lower means smaller files with more visible compression.">
                <input
                  id="compress-quality"
                  type="range"
                  min={0.35}
                  max={0.92}
                  step={0.01}
                  value={imageQuality}
                  onChange={(event) => {
                    setImageQuality(parseFloat(event.target.value));
                    setResult(null);
                  }}
                  className="editor-range"
                />
              </Field>
              <Field label="Maximum image dimension" htmlFor="compress-dimension" hint="Larger images are downscaled to this longest side (in pixels).">
                <Select
                  id="compress-dimension"
                  value={String(maxDimension)}
                  onChange={(event) => {
                    setMaxDimension(parseInt(event.target.value, 10));
                    setResult(null);
                  }}
                >
                  <option value="2400">2400 px — highest quality</option>
                  <option value="1600">1600 px — balanced</option>
                  <option value="1200">1200 px — smaller files</option>
                  <option value="800">800 px — smallest files</option>
                </Select>
              </Field>
            </>
          ) : null}
        </div>

        <div className="mt-5">
          <Checkbox
            checked={removeMetadata}
            onChange={(event) => {
              setRemoveMetadata(event.target.checked);
              setResult(null);
            }}
            label="Remove document metadata"
            hint="Strips title, author, subject, keywords and producer information."
          />
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={() => void compress()} loading={running} leftIcon={<FileArchive aria-hidden className="size-5" />} data-testid="compress-submit">
            {running ? "Compressing…" : "Compress PDF"}
          </Button>
          <span className="text-sm text-muted">Current size: {formatBytes(originalSize)}</span>
        </div>
        {running ? <ProgressBar value={progress} label={stage ?? "Compressing"} className="mt-4" /> : null}
        <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
      </ToolCard>

      {result ? (
        <ResultPanel
          title={savedBytes > 0 ? "Your compressed PDF is ready" : "This PDF is already well optimized"}
          description={
            savedBytes > 0
              ? `The file is ${formatBytes(savedBytes)} (${savedPercent}%) smaller than the original.`
              : "The optimizer could not make this file smaller without losing quality, so the original file is provided unchanged."
          }
          fileName={outputName}
          fileSize={result.newSize}
          meta={
            savedBytes > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-success">
                <ArrowDown aria-hidden className="size-3.5" />
                {savedPercent}% smaller
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-muted">
                <Minus aria-hidden className="size-3.5" /> no change
              </span>
            )
          }
          onDownload={() => downloadBytes(result.bytes, outputName)}
          downloadLabel={savedBytes > 0 ? "Download compressed PDF" : "Download PDF"}
          testId="compress-result"
        >
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-line bg-white px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Before</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{formatBytes(result.originalSize)}</p>
            </div>
            <div className="rounded-xl border border-line bg-white px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">After</p>
              <p className={cn("mt-0.5 text-sm font-semibold", savedBytes > 0 ? "text-success" : "text-ink")}>{formatBytes(result.newSize)}</p>
            </div>
            <div className="rounded-xl border border-line bg-white px-3 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Images</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">
                {result.imagesRecompressed} re-encoded
                {result.imagesSkipped > 0 ? <span className="font-normal text-muted"> · {result.imagesSkipped} kept</span> : null}
              </p>
            </div>
          </div>
          {result.notes.length > 0 ? (
            <div className="mt-4 rounded-xl border border-blue-100 bg-white/80 px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Info aria-hidden className="size-3.5 text-primary" /> Details
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
                {result.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </ResultPanel>
      ) : null}

      {!result && level === "light" && !running ? (
        <Alert tone="info" title="Tip: scanned PDFs benefit most from strong optimization">
          Text-only PDFs are usually already compact and may not shrink at all. If the compressed file would not be smaller, the original is kept and we tell you.
        </Alert>
      ) : null}
    </>
  );
}
