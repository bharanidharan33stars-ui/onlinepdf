import Link from "next/link";
import { FileText, ShieldCheck } from "lucide-react";
import { SITE } from "@/lib/config";
import { POPULAR_TOOLS, TOOLS } from "@/lib/tools/registry";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="no-print border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <Link href="/" className="inline-flex items-center gap-2" aria-label={`${SITE.name} home`}>
            <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-dark text-white">
              <FileText aria-hidden className="size-5" strokeWidth={2.2} />
            </span>
            <span className="text-[19px] font-bold tracking-tight text-ink">
              PDF<span className="text-primary">Craft</span>
            </span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
            A free, private PDF editor and toolkit that runs entirely in your browser. No uploads, no accounts, no limits.
          </p>
          <div className="mt-5 inline-flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs leading-relaxed text-emerald-900">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
            <span>Your documents stay on your device. All PDF processing happens locally in your browser.</span>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">Popular tools</h3>
          <ul className="mt-4 space-y-2.5">
            {POPULAR_TOOLS.slice(0, 7).map((tool) => (
              <li key={tool.slug}>
                <Link href={`/tools/${tool.slug}`} className="text-sm text-muted transition-colors hover:text-primary">
                  {tool.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">All tools</h3>
          <ul className="mt-4 space-y-2.5">
            {TOOLS.filter((t) => !t.popular)
              .slice(0, 7)
              .map((tool) => (
                <li key={tool.slug}>
                  <Link href={`/tools/${tool.slug}`} className="text-sm text-muted transition-colors hover:text-primary">
                    {tool.name}
                  </Link>
                </li>
              ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-ink">Product</h3>
          <ul className="mt-4 space-y-2.5">
            <li>
              <Link href="/editor" className="text-sm text-muted transition-colors hover:text-primary">
                PDF Editor
              </Link>
            </li>
            <li>
              <Link href="/#tools" className="text-sm text-muted transition-colors hover:text-primary">
                All tools
              </Link>
            </li>
            <li>
              <Link href="/#features" className="text-sm text-muted transition-colors hover:text-primary">
                Features
              </Link>
            </li>
            <li>
              <Link href="/#privacy" className="text-sm text-muted transition-colors hover:text-primary">
                Privacy &amp; security
              </Link>
            </li>
            <li>
              <Link href="/#faq" className="text-sm text-muted transition-colors hover:text-primary">
                FAQ
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:px-6 lg:px-8">
          <p>
            © {year} {SITE.name}. Free to use, forever.
          </p>
          <p className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-success" aria-hidden />
            100% client-side · No files are uploaded to any server
          </p>
        </div>
      </div>
    </footer>
  );
}
