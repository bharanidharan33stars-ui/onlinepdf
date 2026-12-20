"use client";

import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { useDropzone, type FileRejection } from "react-dropzone";
import { FileUp, KeyRound, LockKeyhole, ShieldCheck, UploadCloud } from "lucide-react";
import { MAX_FILE_SIZE_MB } from "@/lib/config";
import { cn, formatBytes } from "@/lib/utils";
import { useEditorStore } from "@/lib/editor/editor-store";
import { Button } from "@/components/ui/button";
import { Alert, Spinner } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";

export interface UploadZoneProps {
  variant?: "hero" | "panel";
  /** Called after a PDF was opened successfully. Defaults to navigating to /editor. */
  onOpened?: () => void;
}

interface PasswordState {
  file: File;
  message: string;
  wrong: boolean;
}

export function UploadZone({ variant = "hero", onOpened }: UploadZoneProps) {
  const router = useRouter();
  const openMainFile = useEditorStore((s) => s.openMainFile);
  const status = useEditorStore((s) => s.status);
  const loadingStage = useEditorStore((s) => s.loadingStage);
  const [passwordState, setPasswordState] = useState<PasswordState | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [workingFile, setWorkingFile] = useState<string | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const busy = status === "loading";

  const openFile = useCallback(
    async (file: File, pw?: string) => {
      setError(null);
      setWorkingFile(`${file.name} · ${formatBytes(file.size)}`);
      const info = await openMainFile(file, pw);
      setWorkingFile(null);
      if (!info) {
        setPasswordState(null);
        setPassword("");
        if (onOpened) onOpened();
        else router.push("/editor");
        return;
      }
      if (info.code === "PASSWORD_REQUIRED" || info.code === "WRONG_PASSWORD") {
        setPasswordState({ file, message: info.message, wrong: info.code === "WRONG_PASSWORD" });
        setPassword("");
        window.setTimeout(() => passwordRef.current?.focus(), 30);
        return;
      }
      setPasswordState(null);
      setError(info.message);
    },
    [onOpened, openMainFile, router],
  );

  const onDrop = useCallback(
    (accepted: File[]) => {
      const file = accepted[0];
      if (file) void openFile(file);
    },
    [openFile],
  );

  const onDropRejected = useCallback((rejections: FileRejection[]) => {
    const first = rejections[0];
    if (!first) return;
    const code = first.errors[0]?.code;
    if (code === "file-too-large") {
      setError(`This PDF is too large. The maximum supported size is ${MAX_FILE_SIZE_MB} MB.`);
    } else if (code === "file-invalid-type") {
      setError("That file is not a PDF. Please choose a file ending in .pdf.");
    } else if (code === "too-many-files") {
      setError("Please choose one PDF file at a time.");
    } else {
      setError(first.errors[0]?.message || "This file could not be added.");
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    onDropRejected,
    accept: { "application/pdf": [".pdf"] },
    multiple: false,
    maxSize: MAX_FILE_SIZE_MB * 1024 * 1024,
    disabled: busy || !!passwordState,
    noClick: !!passwordState,
    noKeyboard: !!passwordState,
  });

  const submitPassword = () => {
    if (!passwordState) return;
    if (!password) {
      setPasswordState({ ...passwordState, message: "Enter the password to open this PDF.", wrong: false });
      passwordRef.current?.focus();
      return;
    }
    void openFile(passwordState.file, password);
  };

  const onPasswordKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submitPassword();
    }
    if (event.key === "Escape") {
      setPasswordState(null);
      setPassword("");
    }
  };

  const isHero = variant === "hero";

  return (
    <div className="w-full">
      {passwordState ? (
        <div
          className={cn(
            "relative overflow-hidden rounded-3xl border border-blue-200 bg-white p-6 text-left shadow-card sm:p-8",
            isHero && "animate-scale-in",
          )}
        >
          <div className="flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <LockKeyhole aria-hidden className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-semibold text-ink">This PDF is password-protected</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                Enter the password for <span className="font-medium text-ink">{passwordState.file.name}</span> to open it in the editor. The
                password is only used on this device to decrypt the document.
              </p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <label htmlFor="upload-password" className="sr-only">
                  PDF password
                </label>
                <Input
                  ref={passwordRef}
                  id="upload-password"
                  type="password"
                  autoComplete="off"
                  placeholder="Enter password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  onKeyDown={onPasswordKeyDown}
                  disabled={busy}
                  aria-invalid={passwordState.wrong}
                  aria-describedby={passwordState.wrong ? "upload-password-error" : undefined}
                  className="sm:max-w-xs"
                />
                <div className="flex gap-2">
                  <Button onClick={submitPassword} loading={busy} leftIcon={<KeyRound aria-hidden className="size-4" />}>
                    {busy ? "Unlocking…" : "Unlock & open"}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setPasswordState(null);
                      setPassword("");
                      setError(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
              {passwordState.wrong ? (
                <p id="upload-password-error" role="alert" className="mt-2 text-sm font-medium text-danger">
                  {passwordState.message}
                </p>
              ) : null}
              {busy ? (
                <p className="mt-3 inline-flex items-center gap-2 text-xs text-muted">
                  <Spinner className="size-3.5 text-primary" /> {loadingStage ?? "Unlocking…"}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div
          {...getRootProps({
            role: "button",
            tabIndex: 0,
            "aria-label": "Upload a PDF file: drop it here or press Enter to browse",
            "aria-busy": busy,
            "data-testid": "upload-dropzone",
            onClick: (event) => {
              // The primary button handles its own click; avoid opening the picker twice.
              if ((event.target as HTMLElement).closest("[data-open-picker]")) return;
              open();
            },
          })}
          className={cn(
            "group relative w-full cursor-pointer overflow-hidden rounded-3xl border-2 border-dashed bg-white text-center transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
            isHero ? "border-blue-200 p-7 shadow-card hover:border-primary/60 hover:shadow-pop sm:p-10" : "border-line p-6 hover:border-primary/50 hover:bg-surface sm:p-8",
            isDragActive && "scale-[1.01] border-primary bg-primary-soft shadow-pop",
            busy && "pointer-events-none opacity-90",
          )}
        >
          <input {...getInputProps({ "aria-label": "Choose a PDF file", "data-testid": "pdf-upload-input" })} />
          {isDragActive ? (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-primary-soft/95 backdrop-blur-sm">
              <UploadCloud aria-hidden className="size-10 text-primary" />
              <p className="text-base font-semibold text-primary">Drop your PDF to start editing</p>
            </div>
          ) : null}

          {busy ? (
            <div className="flex flex-col items-center justify-center gap-3 py-4" role="status" aria-live="polite">
              <Spinner className="size-8 text-primary" />
              <p className="text-sm font-semibold text-ink">{loadingStage ?? "Opening your PDF…"}</p>
              {workingFile ? <p className="max-w-full truncate text-xs text-muted">{workingFile}</p> : null}
              <p className="text-xs text-muted">This happens entirely on your device — nothing is uploaded.</p>
            </div>
          ) : (
            <>
              <div
                className={cn(
                  "mx-auto flex items-center justify-center rounded-2xl bg-gradient-to-br from-primary-soft to-blue-100 text-primary ring-1 ring-blue-100 transition-transform duration-200 group-hover:-translate-y-0.5",
                  isHero ? "size-16" : "size-12",
                )}
              >
                <FileUp aria-hidden className={isHero ? "size-8" : "size-6"} />
              </div>
              <h3 className={cn("mt-4 font-semibold text-ink", isHero ? "text-lg sm:text-xl" : "text-base")}>
                {isDragActive ? "Drop to open" : "Drop your PDF here"}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">
                or choose a file from your device. You can edit, annotate, organize and export it right away.
              </p>
              <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <span
                  data-open-picker
                  role="presentation"
                  onClick={(event) => {
                    event.stopPropagation();
                    open();
                  }}
                  className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-6 text-[15px] font-medium text-white shadow-sm shadow-blue-600/25 transition-colors hover:bg-primary-dark"
                >
                  <UploadCloud aria-hidden className="size-5" />
                  Upload PDF
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <ShieldCheck aria-hidden className="size-4 text-success" />
                  Max {MAX_FILE_SIZE_MB} MB · Stays on your device
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {error ? (
        <Alert tone="error" className="mt-3 text-left" title="Could not open that file">
          {error}
        </Alert>
      ) : null}
    </div>
  );
}
