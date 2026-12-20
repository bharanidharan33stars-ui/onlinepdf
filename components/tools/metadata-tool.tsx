"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FilePenLine, RotateCcw, Save, Tags } from "lucide-react";
import type { MetadataFields } from "@/types/pdf";
import { downloadBytes, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { EMPTY_METADATA } from "@/lib/pdf/operations";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert, Skeleton } from "@/components/ui/feedback";
import { ResultPanel, SinglePdfPicker, SourceHeader } from "./parts";
import { ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

export function MetadataTool() {
  const pdf = useSinglePdf();
  if (!pdf.source) {
    return (
      <SinglePdfPicker
        pdf={pdf}
        title="Select the PDF whose metadata you want to edit"
        description="Drop it here or click to browse. View and change the title, author, subject, keywords and dates stored inside the document."
      />
    );
  }
  return <MetadataWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />;
}

type MetadataKey = keyof MetadataFields;

interface MetadataFieldConfig {
  key: MetadataKey;
  label: string;
  hint: string;
  placeholder: string;
  type?: "text" | "datetime-local" | "textarea";
  wide?: boolean;
  maxLength?: number;
}

const FIELDS: MetadataFieldConfig[] = [
  { key: "title", label: "Title", hint: "The document's name shown in reader title bars and search results.", placeholder: "e.g. Quarterly Report 2026", wide: true, maxLength: 300 },
  { key: "author", label: "Author", hint: "Person or organization that created the document.", placeholder: "e.g. Jane Doe", maxLength: 200 },
  { key: "subject", label: "Subject", hint: "A short description of what the document is about.", placeholder: "e.g. Financial summary", maxLength: 300 },
  { key: "keywords", label: "Keywords", hint: "Separate keywords with commas. Stored space-separated inside the PDF.", placeholder: "report, finance, 2026", wide: true },
  { key: "creator", label: "Creator", hint: "The application or tool that originally created the content.", placeholder: "e.g. Word", maxLength: 200 },
  { key: "producer", label: "Producer", hint: "The tool that produced the PDF file itself.", placeholder: "PDFCraft (pdf-lib)", maxLength: 200 },
  { key: "creationDate", label: "Created", hint: "When the document was created (stored in UTC).", placeholder: "", type: "datetime-local" },
  { key: "modificationDate", label: "Modified", hint: "When the document was last changed (stored in UTC).", placeholder: "", type: "datetime-local" },
];

function MetadataWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [original, setOriginal] = useState<MetadataFields | null>(null);
  const [fields, setFields] = useState<MetadataFields>(EMPTY_METADATA);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ bytes: Uint8Array; fields: MetadataFields } | null>(null);

  const loadMetadata = useCallback(async () => {
    setLoadingMeta(true);
    setLoadError(null);
    try {
      const meta = await runPdfTask("read-metadata", { bytes: source.bytes, password: source.password });
      setOriginal(meta);
      setFields(meta);
    } catch (err) {
      setLoadError(describePdfError(err).message);
    }
    setLoadingMeta(false);
  }, [source]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  const update = (key: MetadataKey, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    setError(null);
    setResult(null);
  };

  const dirty = original ? (Object.keys(original) as MetadataKey[]).some((key) => original[key] !== fields[key]) : false;

  const save = async () => {
    setSaving(true);
    setError(null);
    setResult(null);
    try {
      const output = await runPdfTask("write-metadata", { bytes: source.bytes, fields, password: source.password });
      setResult({ bytes: output.bytes, fields });
      setOriginal(fields);
    } catch (err) {
      setError(describePdfError(err).message);
    }
    setSaving(false);
  };

  const outputName = `${sanitizeFilename(fields.title.trim() || source.file.name.replace(/\.pdf$/i, ""), "document")}-metadata.pdf`;

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <div className="space-y-5">
        <ToolCard>
          <StepHeading
            step={1}
            title="Document properties"
            hint={loadingMeta ? "Reading metadata…" : dirty ? "You have unsaved changes" : "These values are stored inside the PDF file"}
          />
          {loadingMeta ? (
            <div className="grid gap-4 sm:grid-cols-2" aria-label="Loading metadata" role="status">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index}>
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="mt-2 h-10 w-full" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div>
              <Alert tone="error" title="Could not read the document metadata">
                {loadError}
              </Alert>
              <Button variant="secondary" className="mt-4" onClick={() => void loadMetadata()} leftIcon={<RotateCcw aria-hidden className="size-4" />}>
                Try again
              </Button>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {FIELDS.map((field) => (
                  <div key={field.key} className={field.wide ? "sm:col-span-2" : undefined}>
                    <Field label={field.label} htmlFor={`meta-${field.key}`} hint={field.hint}>
                      <Input
                        id={`meta-${field.key}`}
                        type={field.type ?? "text"}
                        value={fields[field.key]}
                        placeholder={field.placeholder}
                        maxLength={field.maxLength}
                        onChange={(event) => update(field.key, event.target.value)}
                        data-testid={`meta-${field.key}`}
                      />
                    </Field>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Dates use your local time zone for input and are stored in UTC inside the PDF. Clearing a date field removes that date entry from the saved file.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <Button
                  size="lg"
                  onClick={() => void save()}
                  loading={saving}
                  disabled={!dirty && !result}
                  leftIcon={<Save aria-hidden className="size-5" />}
                  data-testid="metadata-submit"
                >
                  {saving ? "Saving metadata…" : "Save metadata"}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setFields(EMPTY_METADATA);
                    setError(null);
                    setResult(null);
                  }}
                  disabled={saving}
                  leftIcon={<FilePenLine aria-hidden className="size-4" />}
                  data-testid="metadata-clear"
                >
                  Clear all fields
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (original) setFields(original);
                    setError(null);
                    setResult(null);
                  }}
                  disabled={!dirty || saving}
                  leftIcon={<RotateCcw aria-hidden className="size-4" />}
                >
                  Revert changes
                </Button>
                {dirty ? <span className="text-xs font-medium text-primary">Unsaved changes</span> : null}
              </div>
              <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
            </>
          )}
        </ToolCard>

        {result ? (
          <ResultPanel
            title="Metadata saved"
            description="The document properties were written into a new copy of your PDF. The page content is unchanged."
            fileName={outputName}
            fileSize={result.bytes.byteLength}
            icon={<Tags aria-hidden className="size-5" />}
            onDownload={() => downloadBytes(result.bytes, outputName)}
            downloadLabel="Download PDF with new metadata"
            testId="metadata-result"
          />
        ) : null}

        {!loadingMeta && !loadError ? (
          <Alert tone="info" title="Metadata does not change the visible pages">
            Properties like Title and Author are descriptive only. To change what appears on the pages, use the{" "}
            <Link href="/editor" className="font-medium text-primary underline underline-offset-2">
              PDF editor
            </Link>{" "}
            or the{" "}
            <Link href="/tools/add-watermark" className="font-medium text-primary underline underline-offset-2">
              watermark
            </Link>{" "}
            and{" "}
            <Link href="/tools/add-page-numbers" className="font-medium text-primary underline underline-offset-2">
              page numbers
            </Link>{" "}
            tools.
          </Alert>
        ) : null}
        <span className="sr-only" data-testid="metadata-dirty">
          {dirty ? "true" : "false"}
        </span>
      </div>
    </>
  );
}
