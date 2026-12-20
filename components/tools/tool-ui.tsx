"use client";

import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { useDropzone, type FileRejection } from "react-dropzone";
import { Eye, EyeOff, FileUp, KeyRound, LockKeyhole, ShieldCheck, UploadCloud, X } from "lucide-react";
import { MAX_FILE_SIZE_MB } from "@/lib/config";
import { cn } from "@/lib/utils";
import { Alert, Spinner } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

export type DropzoneAccept = "pdf" | "images";

export interface ToolDropzoneProps {
  onFiles: (files: File[]) => void;
  onReject?: (message: string) => void;
  accept: DropzoneAccept;
  multiple?: boolean;
  title: string;
  description?: ReactNode;
  busy?: boolean;
  busyLabel?: string;
  compact?: boolean;
  className?: string;
  testId?: string;
  disabled?: boolean;
  children?: ReactNode;
}

const ACCEPT_CONFIG = {
  pdf: { "application/pdf": [".pdf"] },
  images: { "image/png": [".png"], "image/jpeg": [".jpg", ".jpeg"] },
} as const;

/** Reusable drag & drop + click file picker used by every standalone tool. */
export function ToolDropzone({
  onFiles,
  onReject,
  accept,
  multiple = false,
  title,
  description,
  busy = false,
  busyLabel = "Processing…",
  compact = false,
  className,
  testId,
  disabled = false,
  children,
}: ToolDropzoneProps) {
  const [dragError, setDragError] = useState<string | null>(null);

  const handleDrop = useCallback(
    (accepted: File[]) => {
      setDragError(null);
      if (accepted.length > 0) onFiles(accepted);
    },
    [onFiles],
  );

  const handleReject = useCallback(
    (rejections: FileRejection[]) => {
      const first = rejections[0];
      if (!first) return;
      const code = first.errors[0]?.code;
      let message: string;
      if (code === "file-too-large") {
        message =
          accept === "pdf"
            ? `This PDF is too large. The maximum supported size is ${MAX_FILE_SIZE_MB} MB.`
            : `This image is too large. The maximum supported size is ${MAX_FILE_SIZE_MB} MB.`;
      } else if (code === "file-invalid-type") {
        message =
          accept === "pdf"
            ? "That file is not a PDF. Please choose a file ending in .pdf."
            : "Unsupported file type. Please choose PNG or JPG images.";
      } else if (code === "too-many-files") {
        message = "Please choose one file at a time.";
      } else {
        message = first.errors[0]?.message || "This file could not be added.";
      }
      setDragError(message);
      onReject?.(message);
    },
    [accept, onReject],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: handleDrop,
    onDropRejected: handleReject,
    accept: ACCEPT_CONFIG[accept],
    multiple,
    disabled: busy || disabled,
    maxSize: MAX_FILE_SIZE_MB * 1024 * 1024,
  });

  return (
    <div className={className}>
      <div
        {...getRootProps({
          role: "button",
          tabIndex: 0,
          "aria-label": `${title}. Drop files here or press Enter to browse.`,
          "aria-busy": busy,
          "aria-disabled": busy || disabled,
          "data-testid": testId,
        })}
        className={cn(
          "group relative cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed bg-white text-center transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          compact ? "border-line px-5 py-6 hover:border-primary/60 hover:bg-primary-soft/40" : "border-blue-200 px-6 py-10 shadow-card hover:border-primary/60 hover:shadow-pop sm:py-14",
          isDragActive && "scale-[1.01] border-primary bg-primary-soft shadow-pop",
          (busy || disabled) && "pointer-events-none opacity-80",
        )}
      >
        <input {...getInputProps({ "aria-label": accept === "pdf" ? "Choose a PDF file" : "Choose images", "data-testid": testId ? `${testId}-input` : undefined })} />
        {isDragActive ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-primary-soft/95 backdrop-blur-sm">
            <UploadCloud aria-hidden className="size-9 text-primary" />
            <p className="text-base font-semibold text-primary">Drop to add</p>
          </div>
        ) : null}
        {busy ? (
          <div className="flex flex-col items-center justify-center gap-3 py-2" role="status" aria-live="polite">
            <Spinner className="size-7 text-primary" />
            <p className="text-sm font-semibold text-ink">{busyLabel}</p>
          </div>
        ) : (
          <>
            {children ?? (
              <>
                <div
                  className={cn(
                    "mx-auto flex items-center justify-center rounded-2xl bg-gradient-to-br from-primary-soft to-blue-100 text-primary ring-1 ring-blue-100 transition-transform duration-200 group-hover:-translate-y-0.5",
                    compact ? "size-11" : "size-14",
                  )}
                >
                  <FileUp aria-hidden className={compact ? "size-5" : "size-7"} />
                </div>
                <p className={cn("font-semibold text-ink", compact ? "mt-3 text-[15px]" : "mt-4 text-lg")}>{title}</p>
                {description ? <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">{description}</p> : null}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                  <span className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-white shadow-sm shadow-blue-600/25 transition-colors group-hover:bg-primary-dark">
                    <UploadCloud aria-hidden className="size-4" />
                    {multiple ? (accept === "pdf" ? "Choose PDF files" : "Choose images") : accept === "pdf" ? "Choose PDF file" : "Choose images"}
                  </span>
                  {!compact ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                      <ShieldCheck aria-hidden className="size-4 text-success" />
                      Max {MAX_FILE_SIZE_MB} MB · Processed on your device
                    </span>
                  ) : null}
                </div>
              </>
            )}
          </>
        )}
      </div>
      {dragError ? (
        <Alert tone="error" className="mt-3" title="That file could not be added">
          {dragError}
        </Alert>
      ) : null}
    </div>
  );
}

export interface PasswordPanelProps {
  fileName: string;
  message?: string;
  wrong?: boolean;
  busy?: boolean;
  busyLabel?: string;
  onSubmit: (password: string) => void;
  onCancel?: () => void;
}

/** Inline password prompt shown when a PDF is encrypted. */
export function PasswordPanel({ fileName, message, wrong = false, busy = false, busyLabel = "Unlocking…", onSubmit, onCancel }: PasswordPanelProps) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    if (!password) {
      setLocalError("Enter the password to open this PDF.");
      inputRef.current?.focus();
      return;
    }
    setLocalError(null);
    onSubmit(password);
  };

  const error = localError ?? (wrong ? message ?? "Incorrect password. Please try again." : null);

  return (
    <div className="animate-scale-in rounded-2xl border border-blue-200 bg-white p-5 text-left shadow-card sm:p-6" data-testid="password-panel">
      <div className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <LockKeyhole aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-ink">This PDF is password-protected</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Enter the password for <span className="font-medium text-ink">{fileName}</span>. It is only used on this device to decrypt the document.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <label htmlFor={inputId} className="sr-only">
                PDF password
              </label>
              <Input
                ref={inputRef}
                id={inputId}
                type={show ? "text" : "password"}
                autoComplete="off"
                autoFocus
                placeholder="Enter password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setLocalError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    submit();
                  }
                }}
                disabled={busy}
                aria-invalid={!!error}
                aria-describedby={error ? `${inputId}-error` : undefined}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute right-1 top-1 flex size-8 items-center justify-center rounded-lg text-muted hover:bg-slate-100 hover:text-ink"
              >
                {show ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
              </button>
            </div>
            <div className="flex gap-2">
              <Button onClick={submit} loading={busy} leftIcon={<KeyRound aria-hidden className="size-4" />}>
                {busy ? busyLabel : "Unlock"}
              </Button>
              {onCancel ? (
                <Button variant="secondary" onClick={onCancel} disabled={busy}>
                  Cancel
                </Button>
              ) : null}
            </div>
          </div>
          {error ? (
            <p id={`${inputId}-error`} role="alert" className="mt-2 text-sm font-medium text-danger">
              {error}
            </p>
          ) : null}
          {busy ? (
            <p className="mt-3 inline-flex items-center gap-2 text-xs text-muted">
              <Spinner className="size-3.5 text-primary" /> {busyLabel}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Small inline error box with a dismiss button. */
export function ToolError({ message, onDismiss, className }: { message: string | null; onDismiss?: () => void; className?: string }) {
  if (!message) return null;
  return (
    <Alert tone="error" className={cn("relative", className)} title="Something went wrong" role="alert">
      <span className="pr-6">{message}</span>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="absolute right-2 top-2 rounded-md p-1 text-red-700/70 transition-colors hover:bg-red-100 hover:text-red-900"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </Alert>
  );
}

/** A compact file summary row (icon + name + meta). */
export function FileSummary({
  name,
  meta,
  onRemove,
  removeLabel = "Remove file",
  icon,
}: {
  name: string;
  meta?: ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 shadow-sm">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
        {icon ?? <FileUp aria-hidden className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{name}</p>
        {meta ? <p className="mt-0.5 truncate text-xs text-muted">{meta}</p> : null}
      </div>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-red-50 hover:text-danger"
        >
          <X aria-hidden className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
