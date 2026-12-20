"use client";

import type { ReactNode } from "react";
import { CheckCircle2, Download, FileText, Files, RefreshCw } from "lucide-react";
import { formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PasswordPanel, ToolDropzone, ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import type { useSinglePdf } from "./use-single-pdf";

/** Step-1 card for single-PDF tools: dropzone, error and password prompt in one place. */
export function SinglePdfPicker({
  pdf,
  title,
  description,
  testId = "tool-dropzone",
}: {
  pdf: ReturnType<typeof useSinglePdf>;
  title: string;
  description: string;
  testId?: string;
}) {
  return (
    <ToolCard>
      <StepHeading step={1} title={title} />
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
          description={description}
          testId={testId}
        />
      )}
      <ToolError message={pdf.error} onDismiss={() => pdf.setError(null)} className="mt-4" />
    </ToolCard>
  );
}

/** Header strip shown above a loaded tool workspace. */
export function SourceHeader({
  fileName,
  fileSize,
  pageCount,
  onReset,
  resetLabel = "Choose another file",
}: {
  fileName: string;
  fileSize?: number;
  pageCount?: number;
  onReset?: () => void;
  resetLabel?: string;
}) {
  const meta: string[] = [];
  if (typeof fileSize === "number") meta.push(formatBytes(fileSize));
  if (typeof pageCount === "number") meta.push(`${pageCount} ${pageCount === 1 ? "page" : "pages"}`);
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-white px-3.5 py-2.5 shadow-sm">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <FileText aria-hidden className="size-4.5" />
        </span>
        <div className="min-w-0">
          <p className="max-w-[52vw] truncate text-sm font-semibold text-ink sm:max-w-xs" title={fileName}>
            {fileName}
          </p>
          {meta.length > 0 ? <p className="text-xs text-muted">{meta.join(" · ")}</p> : null}
        </div>
      </div>
      {onReset ? (
        <Button variant="secondary" size="sm" onClick={onReset} leftIcon={<RefreshCw aria-hidden className="size-3.5" />}>
          {resetLabel}
        </Button>
      ) : null}
    </div>
  );
}

/** Green result card with a prominent download button. */
export function ResultPanel({
  title,
  description,
  fileName,
  fileSize,
  meta,
  onDownload,
  downloadLabel = "Download",
  extra,
  children,
  testId = "tool-result",
  downloadTestId,
  icon,
}: {
  title: string;
  description?: ReactNode;
  fileName?: string;
  fileSize?: number;
  meta?: ReactNode;
  onDownload?: () => void;
  downloadLabel?: string;
  extra?: ReactNode;
  children?: ReactNode;
  testId?: string;
  downloadTestId?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="animate-slide-up rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 sm:p-6" data-testid={testId}>
      <div className="flex items-start gap-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-success shadow-sm ring-1 ring-emerald-100">
          {icon ?? <CheckCircle2 aria-hidden className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          {description ? <div className="mt-1 text-sm leading-relaxed text-emerald-950/80">{description}</div> : null}
          {fileName ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-emerald-200/80 bg-white/80 px-3 py-2 text-sm">
              <span className="inline-flex min-w-0 items-center gap-2 font-medium text-ink">
                <Files aria-hidden className="size-4 shrink-0 text-primary" />
                <span className="truncate">{fileName}</span>
              </span>
              {typeof fileSize === "number" ? <span className="text-xs text-muted">{formatBytes(fileSize)}</span> : null}
              {meta ? <span className="text-xs text-muted">{meta}</span> : null}
            </div>
          ) : null}
          {children}
          {onDownload ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={onDownload} leftIcon={<Download aria-hidden className="size-4" />} data-testid={downloadTestId ?? "tool-download"}>
                {downloadLabel}
              </Button>
              {extra}
            </div>
          ) : extra ? (
            <div className="mt-4 flex flex-wrap gap-2">{extra}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
