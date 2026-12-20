import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CheckCircle2, ChevronRight, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { ToolIcon } from "./tool-icons";
import { relatedTools, type ToolMeta } from "@/lib/tools/registry";

/** Page frame shared by all standalone tool pages: header, tool body, steps, related tools. */
export function ToolShell({ tool, children }: { tool: ToolMeta; children: ReactNode }) {
  const related = relatedTools(tool, 4);
  return (
    <div className="flex min-h-dvh flex-col">
      <Navbar />
      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-line bg-gradient-to-b from-blue-50/80 via-white to-white">
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-blue-200/30 blur-3xl" />
          <div className="mx-auto max-w-5xl px-4 pb-8 pt-6 sm:px-6 sm:pb-10 sm:pt-8 lg:px-8">
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
              <Link href="/" className="transition-colors hover:text-primary">
                Home
              </Link>
              <ChevronRight aria-hidden className="size-3.5" />
              <Link href="/#tools" className="transition-colors hover:text-primary">
                Tools
              </Link>
              <ChevronRight aria-hidden className="size-3.5" />
              <span className="font-medium text-ink">{tool.name}</span>
            </nav>
            <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-start">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-dark text-white shadow-card shadow-blue-600/20">
                <ToolIcon icon={tool.icon} className="size-7" />
              </span>
              <div className="min-w-0">
                <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{tool.name}</h1>
                <p className="mt-2 max-w-3xl text-base leading-relaxed text-muted sm:text-[17px]">{tool.tagline}</p>
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-xs font-medium text-emerald-800">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck aria-hidden className="size-4 text-success" /> Files stay on your device
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 aria-hidden className="size-4 text-success" /> Free, no sign-up
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8" aria-label={`${tool.name} workspace`}>
          {children}
        </section>

        <section className="mx-auto max-w-5xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
            <div className="rounded-2xl border border-line bg-surface p-6">
              <h2 className="text-base font-semibold text-ink">How it works</h2>
              <ol className="mt-4 space-y-4">
                {tool.steps.map((step, index) => (
                  <li key={step} className="flex items-start gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white">{index + 1}</span>
                    <span className="pt-1 text-sm leading-snug text-slate-700">{step}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-5 text-sm leading-relaxed text-muted">{tool.description}</p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-ink">Good to know</h2>
              <ul className="mt-4 space-y-3">
                {tool.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700">
                    <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {related.length > 0 ? (
            <div className="mt-10">
              <h2 className="text-base font-semibold text-ink">Related tools</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {related.map((item) => (
                  <Link
                    key={item.slug}
                    href={`/tools/${item.slug}`}
                    className="group flex items-start gap-3 rounded-2xl border border-line bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-card"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                      <ToolIcon icon={item.icon} className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
                        {item.shortName}
                        <ArrowRight aria-hidden className="size-3.5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted">{item.tagline}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </main>
      <Footer />
    </div>
  );
}

/** White card wrapper for tool steps. */
export function ToolCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-white p-5 shadow-card sm:p-6 ${className}`}>{children}</div>;
}

/** Heading used at the top of each step inside a tool. */
export function StepHeading({ step, title, hint }: { step?: number; title: string; hint?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex items-center gap-2.5">
        {typeof step === "number" ? (
          <span className="flex size-6 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">{step}</span>
        ) : null}
        <h2 className="text-base font-semibold text-ink">{title}</h2>
      </div>
      {hint ? <div className="text-xs text-muted">{hint}</div> : null}
    </div>
  );
}
