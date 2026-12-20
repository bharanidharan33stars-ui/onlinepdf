"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileDown, LockKeyhole, ShieldAlert, ShieldCheck } from "lucide-react";
import { useEditorStore } from "@/lib/editor/editor-store";
import { useEditorUiStore } from "@/lib/editor/ui-store";
import { createExport } from "@/lib/editor/export-service";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Alert, ProgressBar } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { downloadBytes, formatBytes } from "@/lib/utils";

interface ExportOutcome {
  bytes: Uint8Array;
  fileName: string;
  warnings: string[];
  redactedPageCount: number;
}

function ensurePdfName(name: string): string {
  const trimmed = name.trim() || "document-edited.pdf";
  return /\.pdf$/i.test(trimmed) ? trimmed : `${trimmed}.pdf`;
}

/** Final export step: page range, optional password, progress and download. */
export function ExportDialog() {
  const request = useEditorUiStore((s) => s.exportRequest);
  const close = useEditorUiStore((s) => s.closeExportDialog);
  const showToast = useEditorUiStore((s) => s.showToast);
  const pages = useEditorStore((s) => s.pages);
  const selectedPageIds = useEditorStore((s) => s.selectedPageIds);
  const annotations = useEditorStore((s) => s.annotations);
  const markSaved = useEditorStore((s) => s.markSaved);

  const [choice, setChoice] = useState<"all" | "selected">("all");
  const [fileName, setFileName] = useState("");
  const [protect, setProtect] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ExportOutcome | null>(null);

  const open = request !== null;
  const selectionIds = request?.pageIds ?? selectedPageIds;
  const selectedCount = useMemo(() => {
    const wanted = new Set(selectionIds);
    return pages.filter((p) => wanted.has(p.id)).length;
  }, [pages, selectionIds]);

  const redactionCount = annotations.filter((a) => a.kind === "redaction").length;
  const whiteoutCount = annotations.filter((a) => a.kind === "whiteout").length;

  useEffect(() => {
    if (!request) return;
    setChoice(request.selectionOnly && selectedCount > 0 ? "selected" : "all");
    setFileName(request.fileName);
    setProtect(false);
    setPassword("");
    setConfirm("");
    setBusy(false);
    setProgress(0);
    setStage("");
    setError(null);
    setOutcome(null);
    // Only reset when a new export request is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const passwordError =
    protect && password.length > 0 && password.length < 4
      ? "Use at least 4 characters."
      : protect && confirm.length > 0 && confirm !== password
        ? "The passwords don’t match."
        : null;

  const canExport = !busy && (!protect || (password.length >= 4 && confirm === password));

  const runExport = async () => {
    if (!request || !canExport) return;
    setBusy(true);
    setError(null);
    setOutcome(null);
    setProgress(0);
    setStage("Preparing export");
    try {
      const pageIds = choice === "selected" ? selectionIds : null;
      if (choice === "selected" && (!pageIds || pageIds.length === 0)) throw new Error("Select at least one page first.");
      // A partial export (extract / selected pages) does not save the whole document.
      const exportedEverything = choice === "all" || (pageIds != null && pageIds.length >= pages.length);
      const finalName = ensurePdfName(fileName);
      const created = await createExport({
        pageIds,
        encrypt: protect ? { userPassword: password, algorithm: "AES-256" } : undefined,
        onProgress: (value, label) => {
          setProgress(value);
          if (label) setStage(label);
        },
      });
      downloadBytes(created.bytes, finalName);
      if (exportedEverything) markSaved();
      setOutcome({ bytes: created.bytes, fileName: finalName, warnings: created.warnings, redactedPageCount: created.redactedPageCount });
      setProgress(1);
      setStage("Done");
      showToast(`Downloaded ${created.pageCount} page${created.pageCount === 1 ? "" : "s"}.`, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The PDF could not be exported.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={request?.title ?? "Download PDF"}
      description="Everything is processed locally in your browser."
      busy={busy}
      size="lg"
      footer={
        outcome ? (
          <>
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
            <Button onClick={() => downloadBytes(outcome.bytes, outcome.fileName)} leftIcon={<Download aria-hidden className="size-4" />}>
              Download again
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void runExport()} loading={busy} disabled={!canExport} leftIcon={<FileDown aria-hidden className="size-4" />}>
              {busy ? "Preparing…" : protect ? "Export protected PDF" : "Export PDF"}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        <Field label="File name" htmlFor="export-name">
          <Input id="export-name" value={fileName} onChange={(event) => setFileName(event.target.value)} disabled={busy} spellCheck={false} />
        </Field>

        {pages.length > 1 ? (
          <fieldset disabled={busy} className="space-y-2">
            <legend className="text-[13px] font-medium text-ink">Pages to export</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-colors ${choice === "all" ? "border-primary bg-primary-soft/60" : "border-line hover:border-slate-300"}`}>
                <input type="radio" name="export-pages" checked={choice === "all"} onChange={() => setChoice("all")} className="accent-primary" />
                <span className="font-medium text-ink">All pages</span>
                <span className="ml-auto text-xs text-muted">{pages.length}</span>
              </label>
              <label className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition-colors ${choice === "selected" ? "border-primary bg-primary-soft/60" : "border-line hover:border-slate-300"} ${selectedCount === 0 ? "cursor-not-allowed opacity-50" : ""}`}>
                <input type="radio" name="export-pages" checked={choice === "selected"} onChange={() => setChoice("selected")} disabled={selectedCount === 0} className="accent-primary" />
                <span className="font-medium text-ink">Selected pages</span>
                <span className="ml-auto text-xs text-muted">{selectedCount}</span>
              </label>
            </div>
          </fieldset>
        ) : null}

        <div className="rounded-xl border border-line">
          <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-sm">
            <input type="checkbox" checked={protect} onChange={(event) => setProtect(event.target.checked)} disabled={busy} className="size-4 accent-primary" />
            <LockKeyhole aria-hidden className="size-4 text-slate-500" />
            <span className="font-medium text-ink">Protect with a password</span>
          </label>
          {protect ? (
            <div className="grid gap-2 border-t border-line p-3 sm:grid-cols-2">
              <Field label="Password" htmlFor="export-password">
                <Input id="export-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} />
              </Field>
              <Field label="Confirm password" htmlFor="export-password-confirm" error={passwordError}>
                <Input id="export-password-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} disabled={busy} />
              </Field>
              <p className="text-xs text-muted sm:col-span-2">AES-256 encryption. Keep the password safe — it cannot be recovered.</p>
            </div>
          ) : null}
        </div>

        {redactionCount > 0 ? (
          <Alert tone="warning" title="Redacted pages are flattened">
            Pages with {redactionCount === 1 ? "a redaction" : `${redactionCount} redactions`} are rebuilt as images on export so the covered content is permanently removed. Text on those pages is no longer selectable.
          </Alert>
        ) : null}

        {whiteoutCount > 0 ? (
          <Alert tone="info" title="Whiteout only covers content visually">
            The underlying text is still in the file. Use redaction for sensitive information.
          </Alert>
        ) : null}

        {busy || outcome ? <ProgressBar value={progress} label={stage || "Exporting"} /> : null}

        {error ? (
          <Alert tone="error" title="Export failed">
            {error}
          </Alert>
        ) : null}

        {outcome ? (
          <Alert tone="success" title={`PDF ready · ${formatBytes(outcome.bytes.byteLength)}`} icon={<ShieldCheck aria-hidden className="mt-0.5 size-4 text-success" />}>
            Your download should have started. {outcome.redactedPageCount > 0 ? `${outcome.redactedPageCount} page${outcome.redactedPageCount === 1 ? " was" : "s were"} flattened for secure redaction. ` : ""}
            {outcome.warnings.length > 0 ? `${outcome.warnings.length} non-fatal warning${outcome.warnings.length === 1 ? "" : "s"} occurred during export.` : "No warnings."}
          </Alert>
        ) : null}

        {outcome && outcome.warnings.length > 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950">
            <p className="flex items-center gap-1.5 font-semibold">
              <ShieldAlert aria-hidden className="size-3.5" /> Export warnings
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4">
              {outcome.warnings.slice(0, 6).map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
            {outcome.warnings.length > 6 ? <p className="mt-1">…and {outcome.warnings.length - 6} more.</p> : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
