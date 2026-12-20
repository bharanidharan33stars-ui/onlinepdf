"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, LockOpen, ShieldCheck } from "lucide-react";
import { downloadBytes, formatBytes, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { validatePdfFile } from "@/lib/pdf/pdf-loader";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { ResultPanel } from "./parts";
import { ToolDropzone, ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";

interface UnlockSource {
  file: File;
  bytes: Uint8Array;
}

/**
 * Unlock tool. Unlike other single-PDF tools this one deliberately does not open the
 * document with PDF.js — the uploaded bytes are passed straight to the decryption worker.
 */
export function UnlockTool() {
  const [source, setSource] = useState<UnlockSource | null>(null);
  const [reading, setReading] = useState(false);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wrongPassword, setWrongPassword] = useState(false);
  const [notEncrypted, setNotEncrypted] = useState(false);
  const [result, setResult] = useState<Uint8Array | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const handleFiles = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setReading(true);
    setError(null);
    setWrongPassword(false);
    setNotEncrypted(false);
    setResult(null);
    setPassword("");
    try {
      const bytes = await validatePdfFile(file);
      if (!aliveRef.current) return;
      setSource({ file, bytes });
    } catch (err) {
      if (aliveRef.current) setError(describePdfError(err).message);
    }
    if (aliveRef.current) setReading(false);
  }, []);

  const unlock = async () => {
    if (!source) return;
    setError(null);
    setWrongPassword(false);
    setNotEncrypted(false);
    setResult(null);
    if (!password) {
      setError("Enter the password that opens this PDF.");
      return;
    }
    setRunning(true);
    try {
      const output = await runPdfTask("unlock", { bytes: source.bytes, password });
      if (!aliveRef.current) return;
      if (output.status === "unlocked") {
        setResult(output.bytes);
      } else if (output.status === "not-encrypted") {
        setNotEncrypted(true);
      } else {
        setError(output.message);
      }
    } catch (err) {
      if (!aliveRef.current) return;
      const info = describePdfError(err);
      if (info.code === "WRONG_PASSWORD" || info.code === "PASSWORD_REQUIRED") {
        setWrongPassword(true);
        setError("Incorrect password. Check it and try again — the password is case-sensitive.");
      } else {
        setError(info.message);
      }
    }
    if (aliveRef.current) setRunning(false);
  };

  const reset = () => {
    setSource(null);
    setPassword("");
    setShow(false);
    setError(null);
    setWrongPassword(false);
    setNotEncrypted(false);
    setResult(null);
  };

  const outputName = source ? `${sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document")}-unlocked.pdf` : "unlocked.pdf";

  return (
    <div className="space-y-5">
      {!source ? (
        <ToolCard>
          <StepHeading step={1} title="Select the password-protected PDF" />
          <ToolDropzone
            accept="pdf"
            onFiles={(files) => void handleFiles(files)}
            busy={reading}
            busyLabel="Reading file…"
            title="Select your protected PDF"
            description="Drop it here or click to browse. We only need the password — the file is decrypted locally in your browser."
            testId="tool-dropzone"
          />
          <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
        </ToolCard>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-line bg-white px-3.5 py-2.5 shadow-sm">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <KeyRound aria-hidden className="size-4.5" />
              </span>
              <div className="min-w-0">
                <p className="max-w-[52vw] truncate text-sm font-semibold text-ink sm:max-w-xs" title={source.file.name}>
                  {source.file.name}
                </p>
                <p className="text-xs text-muted">{formatBytes(source.bytes.byteLength)}</p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={reset}>
              Choose another file
            </Button>
          </div>

          <ToolCard>
            <StepHeading step={2} title="Enter the PDF password" hint="Usually the password that was set when the file was protected" />
            <div className="flex max-w-xl flex-col gap-3 sm:flex-row sm:items-start">
              <Field
                label="Password"
                htmlFor="unlock-password"
                className="min-w-0 flex-1"
                error={wrongPassword ? "That password did not work for this PDF." : undefined}
              >
                <div className="relative">
                  <Input
                    id="unlock-password"
                    type={show ? "text" : "password"}
                    autoComplete="off"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setWrongPassword(false);
                      setError(null);
                      setNotEncrypted(false);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void unlock();
                      }
                    }}
                    placeholder="Enter the document password"
                    className="pr-10"
                    aria-invalid={wrongPassword}
                    data-testid="unlock-password"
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
              </Field>
              <Button
                size="md"
                className="sm:mt-[25px]"
                onClick={() => void unlock()}
                loading={running}
                disabled={!password}
                leftIcon={<LockOpen aria-hidden className="size-4" />}
                data-testid="unlock-submit"
              >
                {running ? "Unlocking…" : "Unlock PDF"}
              </Button>
            </div>
            <ToolError message={wrongPassword ? null : error} onDismiss={() => setError(null)} className="mt-4" />
            {notEncrypted ? (
              <Alert tone="info" title="This PDF is not password-protected" className="mt-4">
                The file can already be opened without a password, so there is nothing to unlock. You can use it directly in the{" "}
                <a href="/editor" className="font-medium text-primary underline underline-offset-2">
                  PDF editor
                </a>{" "}
                or{" "}
                <Link href="/tools/protect-pdf" className="font-medium text-primary underline underline-offset-2">
                  protect it with a password
                </Link>
                .
              </Alert>
            ) : null}
          </ToolCard>
        </>
      )}

      {result ? (
        <ResultPanel
          title="Password protection removed"
          description="Your unlocked PDF is ready. It opens without a password in any PDF reader. Keep the original file if you still need the protected copy."
          fileName={outputName}
          fileSize={result.byteLength}
          icon={<ShieldCheck aria-hidden className="size-5" />}
          onDownload={() => downloadBytes(result, outputName)}
          downloadLabel="Download unlocked PDF"
          testId="unlock-result"
          extra={
            <Button variant="secondary" onClick={reset}>
              Unlock another PDF
            </Button>
          }
        />
      ) : null}

      {!source ? (
        <Alert tone="privacy" title="Only works with the correct password">
          We cannot guess or bypass passwords. Decryption uses the password you type and happens entirely on this device — your file and password are never uploaded.
        </Alert>
      ) : null}
    </div>
  );
}
