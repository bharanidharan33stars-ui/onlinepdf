"use client";

import { useEffect } from "react";
import Link from "next/link";
import { FileText, Keyboard, ShieldCheck, Sparkles } from "lucide-react";
import { useEditorStore } from "@/lib/editor/editor-store";
import { useEditorUiStore } from "@/lib/editor/ui-store";
import { Logo } from "@/components/navbar";
import { UploadZone } from "@/components/upload-zone";
import { Alert, Spinner } from "@/components/ui/feedback";
import { EditorWorkspace } from "./editor-workspace";

const FEATURES = [
  {
    icon: FileText,
    title: "Real PDF editing",
    body: "Add text, images, shapes, drawings and signatures on top of any page.",
  },
  {
    icon: ShieldCheck,
    title: "100% on-device",
    body: "Files are opened and saved in your browser. Nothing is uploaded.",
  },
  {
    icon: Keyboard,
    title: "Powerful tools",
    body: "Manage pages, highlight, redact, and export exactly what you need.",
  },
] as const;

function EditorLanding() {
  const error = useEditorStore((s) => s.error);
  const setShortcutsOpen = useEditorUiStore((s) => s.setShortcutsOpen);

  return (
    <div className="flex min-h-dvh flex-col bg-surface/50">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-white px-4 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-1" aria-label="Editor header">
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-slate-100 hover:text-ink sm:inline-flex"
          >
            <Keyboard aria-hidden className="size-3.5" />
            Shortcuts
          </button>
          <Link href="/#tools" className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-slate-100 hover:text-ink">
            All tools
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-primary-soft px-3 py-1 text-[11px] font-semibold text-primary">
            <Sparkles aria-hidden className="size-3" />
            Free · Private · No sign-up
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Edit your PDF in the browser</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
            Open a PDF to annotate, organize and export it. Everything runs on your device.
          </p>
        </div>

        <div className="mt-7 rounded-3xl border border-line bg-white p-3 shadow-card sm:p-5">
          <UploadZone variant="panel" onOpened={() => undefined} />
        </div>

        {error ? (
          <Alert tone="error" className="mt-4" title="The last file could not be opened">
            {error.message}
          </Alert>
        ) : null}

        <div className="mt-7 grid gap-3 sm:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="rounded-2xl border border-line bg-white p-4 shadow-sm">
                <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Icon aria-hidden className="size-4.5" />
                </span>
                <h2 className="mt-2.5 text-[13px] font-semibold text-ink">{feature.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">{feature.body}</p>
              </div>
            );
          })}
        </div>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted">
          <ShieldCheck aria-hidden className="size-3.5 text-success" />
          Your documents stay on your device. No uploads, accounts or tracking.
        </p>
      </main>
    </div>
  );
}

function EditorLoading() {
  const stage = useEditorStore((s) => s.loadingStage);
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-surface px-4">
      <Logo />
      <Spinner className="size-8 text-primary" label="Opening your PDF" />
      <div className="text-center">
        <p className="text-sm font-semibold text-ink" role="status" aria-live="polite">
          {stage ?? "Opening your PDF…"}
        </p>
        <p className="mt-1 text-xs text-muted">This happens entirely on your device.</p>
      </div>
    </div>
  );
}

/** Root of the /editor route: landing, loading, or the full workspace. */
export function EditorApp() {
  const status = useEditorStore((s) => s.status);
  const pageCount = useEditorStore((s) => s.pages.length);
  const setLeftPanel = useEditorStore((s) => s.setLeftPanel);
  const setRightPanel = useEditorStore((s) => s.setRightPanel);

  // On small screens the side panels start closed (they open as drawers).
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(max-width: 1023px)").matches) {
      setLeftPanel(false);
      setRightPanel(false);
    }
  }, [setLeftPanel, setRightPanel]);

  const workspaceOpen = pageCount > 0 && (status === "ready" || status === "loading");
  if (workspaceOpen) return <EditorWorkspace />;
  if (status === "loading") return <EditorLoading />;
  return <EditorLanding />;
}
