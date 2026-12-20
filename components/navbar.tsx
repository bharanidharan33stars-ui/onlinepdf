"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { FileText, Menu, X } from "lucide-react";
import { SITE } from "@/lib/config";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/editor", label: "Editor" },
  { href: "/#tools", label: "All Tools" },
  { href: "/#privacy", label: "Privacy" },
  { href: "/#faq", label: "FAQ" },
];

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group inline-flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label={`${SITE.name} home`}>
      <span className="relative flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-dark text-white shadow-sm shadow-blue-600/25 transition-transform group-hover:-rotate-3">
        <FileText aria-hidden className="size-5" strokeWidth={2.2} />
      </span>
      {!compact ? (
        <span className="text-[19px] font-bold tracking-tight text-ink">
          PDF<span className="text-primary">Craft</span>
        </span>
      ) : null}
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <header className={cn("no-print sticky top-0 z-50 border-b transition-all duration-200", scrolled || open ? "border-line bg-white/90 backdrop-blur-md" : "border-transparent bg-white/70 backdrop-blur-sm")}>
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8" aria-label="Main navigation">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((link) => {
            const active = link.href === "/editor" && pathname.startsWith("/editor");
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active ? "bg-primary-soft text-primary" : "text-muted hover:bg-slate-100 hover:text-ink",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <Link
            href="/editor"
            className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-5 text-sm font-medium text-white shadow-sm shadow-blue-600/20 transition-colors hover:bg-primary-dark active:bg-blue-900"
          >
            Open Editor
          </Link>
        </div>
        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-xl text-ink transition-colors hover:bg-slate-100 md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
        </button>
      </nav>
      {open ? (
        <div id="mobile-menu" className="animate-fade-in border-t border-line bg-white px-4 pb-4 pt-2 md:hidden">
          <div className="flex flex-col">
            {NAV_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="rounded-lg px-3 py-2.5 text-[15px] font-medium text-ink hover:bg-surface" onClick={() => setOpen(false)}>
                {link.label}
              </Link>
            ))}
          </div>
          <Link
            href="/editor"
            className="mt-3 flex h-11 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
            onClick={() => setOpen(false)}
          >
            Open Editor
          </Link>
        </div>
      ) : null}
    </header>
  );
}
