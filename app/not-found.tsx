import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, FileQuestion, Home, Wrench } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-20">
        <div className="mx-auto max-w-lg text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <FileQuestion aria-hidden className="size-8" />
          </span>
          <p className="mt-6 text-sm font-bold uppercase tracking-widest text-primary">404 — Page not found</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">We couldn&apos;t find that page</h1>
          <p className="mt-3 text-base leading-relaxed text-muted">
            The page may have been moved, or the link might be mistyped. Let&apos;s get you back to editing your PDFs.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-white shadow-sm shadow-blue-600/25 transition-colors hover:bg-primary-dark"
            >
              <Home aria-hidden className="size-4" />
              Back to home
            </Link>
            <Link
              href="/#tools"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-5 text-sm font-medium text-ink transition-colors hover:border-blue-200 hover:bg-surface"
            >
              <Wrench aria-hidden className="size-4" />
              Browse all tools
            </Link>
          </div>
          <p className="mt-8 inline-flex items-center gap-1.5 text-sm text-muted">
            <ArrowLeft aria-hidden className="size-4" />
            Looking for the editor?{" "}
            <Link href="/editor" className="font-medium text-primary underline underline-offset-2 hover:text-primary-dark">
              Open PDFCraft Editor
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
