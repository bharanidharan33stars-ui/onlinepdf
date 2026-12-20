"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import type { EncryptSettings } from "@/types/pdf";
import { downloadBytes, sanitizeFilename } from "@/lib/utils";
import { describePdfError } from "@/lib/pdf/errors";
import { runPdfTask } from "@/lib/pdf/worker-client";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { ResultPanel, SinglePdfPicker, SourceHeader } from "./parts";
import { ToolError } from "./tool-ui";
import { StepHeading, ToolCard } from "./tool-shell";
import { useSinglePdf, type LoadedPdfSource } from "./use-single-pdf";

interface PermissionRow {
  key: keyof NonNullable<EncryptSettings["permissions"]>;
  label: string;
  hint: string;
}

const PERMISSION_ROWS: PermissionRow[] = [
  { key: "printing", label: "Printing", hint: "Allow printing the document." },
  { key: "copying", label: "Copying text and graphics", hint: "Allow copying content to the clipboard." },
  { key: "modifying", label: "Changing the document", hint: "Allow editing the document content." },
  { key: "annotating", label: "Adding annotations", hint: "Allow comments and form annotations." },
  { key: "fillingForms", label: "Filling form fields", hint: "Allow filling in interactive forms." },
  { key: "contentAccessibility", label: "Accessibility extraction", hint: "Allow screen readers to read the content." },
  { key: "documentAssembly", label: "Page assembly", hint: "Allow inserting, rotating and deleting pages." },
];

function passwordStrength(password: string): { score: 0 | 1 | 2 | 3; label: string; tone: string } {
  if (!password) return { score: 0, label: "No password", tone: "text-muted" };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (password.length < 8) return { score: 1, label: "Weak — use at least 8 characters", tone: "text-danger" };
  if (score <= 2) return { score: 1, label: "Fair — add numbers and symbols", tone: "text-amber-600" };
  if (score <= 4) return { score: 2, label: "Good", tone: "text-primary" };
  return { score: 3, label: "Strong", tone: "text-success" };
}

export function ProtectTool() {
  const pdf = useSinglePdf();
  if (!pdf.source) {
    return (
      <SinglePdfPicker
        pdf={pdf}
        title="Select the PDF to protect"
        description="Drop it here or click to browse. Then set a password that will be required to open the file."
      />
    );
  }
  return <ProtectWorkspace key={pdf.loadId} source={pdf.source} onReset={pdf.reset} />;
}

function ProtectWorkspace({ source, onReset }: { source: LoadedPdfSource; onReset: () => void }) {
  const [userPassword, setUserPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [show, setShow] = useState(false);
  const [algorithm, setAlgorithm] = useState<NonNullable<EncryptSettings["algorithm"]>>("AES-256");
  const [useOwnerPassword, setUseOwnerPassword] = useState(false);
  const [ownerPassword, setOwnerPassword] = useState("");
  const [permissions, setPermissions] = useState<Record<PermissionRow["key"], boolean>>({
    printing: true,
    copying: true,
    modifying: false,
    annotating: true,
    fillingForms: true,
    contentAccessibility: true,
    documentAssembly: false,
  });
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Uint8Array | null>(null);

  const strength = useMemo(() => passwordStrength(userPassword), [userPassword]);
  const mismatch = confirmPassword.length > 0 && userPassword !== confirmPassword;
  const tooShort = userPassword.length > 0 && userPassword.length < 6;
  const canSubmit = userPassword.length >= 6 && userPassword === confirmPassword && !running;

  const togglePermission = (key: PermissionRow["key"]) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
    setResult(null);
  };

  const apply = async () => {
    setError(null);
    setResult(null);
    if (userPassword.length < 6) {
      setError("Use a password with at least 6 characters.");
      return;
    }
    if (userPassword !== confirmPassword) {
      setError("The passwords do not match. Please re-enter them.");
      return;
    }
    if (useOwnerPassword && ownerPassword.length > 0 && ownerPassword === userPassword) {
      setError("Choose an owner password that is different from the user password.");
      return;
    }
    setRunning(true);
    try {
      const settings: EncryptSettings = {
        userPassword,
        ownerPassword: useOwnerPassword && ownerPassword ? ownerPassword : undefined,
        algorithm,
        permissions,
      };
      const output = await runPdfTask("protect", { bytes: source.bytes, password: source.password, settings });
      setResult(output.bytes);
    } catch (err) {
      const info = describePdfError(err);
      setError(info.code === "UNKNOWN" && /crypto|not available/i.test(info.message) ? info.message : info.message);
    }
    setRunning(false);
  };

  const outputName = `${sanitizeFilename(source.file.name.replace(/\.pdf$/i, ""), "document")}-protected.pdf`;
  const allowed = PERMISSION_ROWS.filter((row) => permissions[row.key]).length;

  return (
    <>
      <SourceHeader fileName={source.file.name} fileSize={source.file.size} pageCount={source.numPages} onReset={onReset} />
      <div className="space-y-5">
        <ToolCard>
          <StepHeading step={1} title="Set the document password" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Password"
              htmlFor="protect-password"
              hint="Required to open the protected PDF. It is never sent anywhere and cannot be recovered by us."
              error={tooShort ? "Use at least 6 characters." : undefined}
            >
              <div className="relative">
                <Input
                  id="protect-password"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={userPassword}
                  onChange={(event) => {
                    setUserPassword(event.target.value);
                    setResult(null);
                  }}
                  placeholder="Enter a strong password"
                  className="pr-10"
                  aria-invalid={tooShort}
                  data-testid="protect-password"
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
            <Field label="Confirm password" htmlFor="protect-confirm" error={mismatch ? "Passwords do not match." : undefined}>
              <Input
                id="protect-confirm"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value);
                  setResult(null);
                }}
                placeholder="Re-enter the password"
                aria-invalid={mismatch}
                data-testid="protect-confirm"
              />
            </Field>
          </div>
          {userPassword ? (
            <div className="mt-3 flex items-center gap-3">
              <div className="flex h-1.5 w-36 overflow-hidden rounded-full bg-slate-200" aria-hidden>
                <span className={`h-full transition-all ${strength.score >= 1 ? "w-1/3 bg-danger" : "w-0"}`} />
                <span className={`h-full transition-all ${strength.score >= 2 ? "w-1/3 bg-amber-400" : "w-0"}`} />
                <span className={`h-full transition-all ${strength.score >= 3 ? "w-1/3 bg-success" : "w-0"}`} />
              </div>
              <span className={`text-xs font-medium ${strength.tone}`}>{strength.label}</span>
            </div>
          ) : null}

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Encryption" htmlFor="protect-algorithm" hint="AES-256 is the strongest and is supported by modern PDF readers.">
              <Select
                id="protect-algorithm"
                value={algorithm}
                onChange={(event) => {
                  setAlgorithm(event.target.value as NonNullable<EncryptSettings["algorithm"]>);
                  setResult(null);
                }}
                data-testid="protect-algorithm"
              >
                <option value="AES-256">AES-256 (recommended)</option>
                <option value="AES-128">AES-128 (legacy compatibility)</option>
              </Select>
            </Field>
            <div className="flex items-end pb-2">
              <Checkbox
                checked={useOwnerPassword}
                onChange={(event) => {
                  setUseOwnerPassword(event.target.checked);
                  setResult(null);
                }}
                label="Use a separate owner password"
                hint="Lets you change permissions later without sharing the open password."
              />
            </div>
          </div>
          {useOwnerPassword ? (
            <div className="mt-4 max-w-sm">
              <Field label="Owner password" htmlFor="protect-owner" hint="Keep this private — it unlocks permission changes.">
                <Input
                  id="protect-owner"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={ownerPassword}
                  onChange={(event) => {
                    setOwnerPassword(event.target.value);
                    setResult(null);
                  }}
                  placeholder="Owner password"
                  data-testid="protect-owner"
                />
              </Field>
            </div>
          ) : null}
        </ToolCard>

        <ToolCard>
          <StepHeading
            step={2}
            title="Permissions"
            hint={`${allowed} of ${PERMISSION_ROWS.length} allowed`}
          />
          <p className="mb-4 text-sm leading-relaxed text-muted">
            Permissions tell compliant PDF readers what the document allows without the owner password. They are advisory flags inside the PDF, not a substitute for the open password.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {PERMISSION_ROWS.map((row) => (
              <div key={row.key} className="rounded-xl border border-line bg-white px-3.5 py-3">
                <Checkbox
                  checked={permissions[row.key]}
                  onChange={() => togglePermission(row.key)}
                  label={<span data-testid={`protect-perm-${row.key}`}>{row.label}</span>}
                  hint={row.hint}
                />
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button
              size="lg"
              onClick={() => void apply()}
              loading={running}
              disabled={!canSubmit}
              leftIcon={<Lock aria-hidden className="size-5" />}
              data-testid="protect-submit"
            >
              {running ? "Protecting…" : "Protect PDF with password"}
            </Button>
            {!userPassword || !confirmPassword ? <span className="text-sm text-muted">Enter and confirm a password to continue.</span> : null}
          </div>
          <ToolError message={error} onDismiss={() => setError(null)} className="mt-4" />
        </ToolCard>

        {result ? (
          <ResultPanel
            title="Your PDF is now password-protected"
            description={
              <>
                Encrypted with <strong className="font-semibold">{algorithm}</strong>. Anyone opening <span className="font-medium">{outputName}</span> will need the password you set. Use the{" "}
                <Link href="/tools/unlock-pdf" className="font-medium text-primary underline underline-offset-2 hover:text-primary-dark">
                  Unlock PDF
                </Link>{" "}
                tool to remove protection later.
              </>
            }
            fileName={outputName}
            fileSize={result.byteLength}
            meta={algorithm}
            icon={<ShieldCheck aria-hidden className="size-5" />}
            onDownload={() => downloadBytes(result, outputName)}
            downloadLabel="Download protected PDF"
            testId="protect-result"
          />
        ) : (
          <Alert tone="info" title="How PDF password protection works">
            The password is applied locally using AES encryption. There is no “recover password” option — if you forget it, the file cannot be opened by anyone, including you. Keep the password somewhere safe.
          </Alert>
        )}
      </div>
    </>
  );
}
