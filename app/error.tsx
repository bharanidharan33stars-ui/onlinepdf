"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

/** Route-level error boundary. Never logs document content — only a short error name. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Keep diagnostics minimal and free of user document data.
    console.error("PDFCraft encountered an unexpected error:", error.name);
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-surface px-4 py-16">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-white p-8 text-center shadow-card">
        <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-red-50 text-danger">
          <AlertTriangle aria-hidden className="size-7" />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink">Something went wrong</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          An unexpected error interrupted this page. Your files were never uploaded and are still on your device. You can try again, or return to the home page.
        </p>
        {error.digest ? <p className="mt-3 text-xs text-slate-400">Reference: {error.digest}</p> : null}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-white shadow-sm shadow-blue-600/25 transition-colors hover:bg-primary-dark"
          >
            <RotateCcw aria-hidden className="size-4" />
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-5 text-sm font-medium text-ink transition-colors hover:border-blue-200 hover:bg-surface"
          >
            <Home aria-hidden className="size-4" />
            Go to home page
          </Link>
        </div>
      </div>
    </div>
  );
}
