import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CircleHelp,
  CloudOff,
  Download,
  FileCheck2,
  FileText,
  Gauge,
  Layers,
  MousePointerClick,
  PenTool,
  ShieldCheck,
  Sparkles,
  Type,
  UserX,
  WifiOff,
  Zap,
} from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { UploadZone } from "@/components/upload-zone";
import { ToolIcon } from "@/components/tools/tool-icons";
import { TOOLS } from "@/lib/tools/registry";
import { MAX_FILE_SIZE_MB, SITE } from "@/lib/config";
import { faqPageSchema, webApplicationSchema } from "@/lib/seo";
import { JsonLd } from "@/components/seo/json-ld";

const FEATURES = [
  {
    icon: Type,
    title: "Add and style text",
    body: "Place new text anywhere, pick from Inter, Times or Courier, and fine-tune size, weight, color, alignment, opacity and rotation.",
  },
  {
    icon: PenTool,
    title: "Annotate freely",
    body: "Draw with the pen, highlighter and eraser, add shapes, sticky notes as text boxes, or highlight real selectable PDF text.",
  },
  {
    icon: Layers,
    title: "Organize pages",
    body: "Reorder with drag and drop, rotate, duplicate, delete, insert blank pages or merge pages from another PDF — all non-destructively.",
  },
  {
    icon: Sparkles,
    title: "Sign, stamp and redact",
    body: "Draw or upload a signature, insert images and whiteout boxes. Secure redaction flattens pages so covered content is truly removed.",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    body: "Files are opened and processed in your browser with WebAssembly and Web Workers. There is no server, no upload and no account.",
  },
  {
    icon: Download,
    title: "Export clean PDFs",
    body: "Download everything, or just selected pages, with original page sizes, rotation and order preserved. No watermarks, no limits.",
  },
];

const STEPS = [
  { icon: MousePointerClick, title: "Open your PDF", body: "Drag and drop a file (up to 150 MB) or pick it from your device. Password-protected files are supported." },
  { icon: PenTool, title: "Edit locally", body: "Add text, images, signatures, shapes, highlights and redactions. Organize, rotate or merge pages as needed." },
  { icon: Download, title: "Download instantly", body: "Export the whole document or selected pages to a new PDF. Your original file is never modified." },
];

const FAQS = [
  {
    q: "Is PDFCraft really free?",
    a: "Yes. Every editor feature and every tool is free to use with no account, no trial limits, no watermarks and no hidden fees.",
  },
  {
    q: "Are my files uploaded to a server?",
    a: "No. PDFCraft is a fully client-side application. Your PDF is read, edited and exported inside your browser tab. There is no backend that receives your documents.",
  },
  {
    q: "Do I need to create an account or install anything?",
    a: "No registration and no installation. Open the site, drop a PDF and start editing. On a phone or tablet the editor adapts with a mobile tool bar.",
  },
  {
    q: "Can I edit the existing text inside a PDF like in Word?",
    a: "No — and be careful of tools that claim otherwise. PDFs store text as positioned glyphs, not as flowing paragraphs. PDFCraft lets you add new text boxes, cover areas (whiteout or redaction), annotate, sign and reorganize pages. Existing text can be highlighted, covered or removed with redaction, but it cannot be reflowed or rewritten in place.",
  },
  {
    q: "What is the difference between whiteout and secure redaction?",
    a: "Whiteout draws a white rectangle on top of the page. It hides content visually, but the text underneath is still in the PDF and can be copied. Redaction is different: when a page contains a redaction box, PDFCraft rasterizes that page, burns the black box into the pixels and replaces the page with the image. The covered text and images are genuinely removed from the exported file — at the cost of losing selectable text on that page.",
  },
  {
    q: "Why did my PDF not get smaller with Compress?",
    a: "Compression depends on what is inside the file. Light optimization rewrites the PDF structure losslessly. Strong optimization re-encodes embedded JPEG images at a lower quality and size. Scanned and image-heavy PDFs shrink the most; already-optimized or text-only PDFs may not shrink at all. If the optimized file would not be smaller, we keep the original file and tell you.",
  },
  {
    q: "Does it work on mobile and tablets?",
    a: "Yes. The website is responsive: tool pages stack cleanly, the editor uses a bottom tool navigation bar on small screens and the side panels open as drawers. Touch drawing works for the pen, highlighter and signature pad.",
  },
  {
    q: "What are the file size and browser limits?",
    a: `PDF files up to ${MAX_FILE_SIZE_MB} MB are supported, configured centrally in lib/config.ts. Very large or complex documents depend on the memory available to your browser. PDFCraft works best in current versions of Chrome, Edge, Firefox and Safari.`,
  },
  {
    q: "Are passwords I set with Protect PDF sent anywhere?",
    a: "No. Encryption and decryption run in a Web Worker on your device using the Web Crypto API and pdf-lib. Choose a password you will remember — there is no password recovery, and Unlock PDF requires the correct password.",
  },
];

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <JsonLd data={[webApplicationSchema(), faqPageSchema(FAQS)]} />
      <Navbar />
      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] bg-gradient-to-b from-blue-50 via-white to-white" />
          <div aria-hidden className="pointer-events-none absolute -left-40 top-10 -z-10 size-[420px] rounded-full bg-blue-200/35 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -right-40 top-32 -z-10 size-[380px] rounded-full bg-indigo-200/30 blur-3xl" />

          <div className="mx-auto max-w-7xl px-4 pb-16 pt-14 sm:px-6 sm:pb-24 sm:pt-20 lg:px-8">
            <div className="mx-auto max-w-3xl text-center">
              <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-blue-100 bg-white/80 px-4 py-1.5 text-xs font-medium text-primary shadow-sm backdrop-blur">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-success" aria-hidden /> 100% free
                </span>
                <span className="text-blue-200" aria-hidden>
                  |
                </span>
                <span>No sign-up</span>
                <span className="text-blue-200" aria-hidden>
                  |
                </span>
                <span>Files never leave your device</span>
              </div>
              <h1 className="mt-6 text-balance text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-[56px] lg:leading-[1.08]">
                Edit PDF Files Online <span className="bg-gradient-to-r from-primary to-primary-dark bg-clip-text text-transparent">for Free</span>
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted sm:text-lg">
                Edit, organize, annotate and manage your PDF documents directly in your browser. No uploads. No registration. Completely free.
              </p>
            </div>

            <div className="mx-auto mt-10 max-w-3xl animate-slide-up">
              <UploadZone variant="hero" />
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-muted sm:text-[13px]">
                <span className="inline-flex items-center gap-1.5">
                  <CloudOff aria-hidden className="size-4 text-success" /> No uploads
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <UserX aria-hidden className="size-4 text-success" /> No registration
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BadgeCheck aria-hidden className="size-4 text-success" /> No watermarks
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Gauge aria-hidden className="size-4 text-success" /> No page limits
                </span>
              </div>
            </div>

            <div className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
              {[
                { value: "15", label: "PDF tools + full editor" },
                { value: "0", label: "Bytes uploaded to servers" },
                { value: `${MAX_FILE_SIZE_MB} MB`, label: "Max file size" },
                { value: "∞", label: "Documents you can edit" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-2xl border border-line bg-white/80 px-4 py-4 text-center shadow-sm backdrop-blur">
                  <p className="text-2xl font-bold tracking-tight text-ink">{stat.value}</p>
                  <p className="mt-0.5 text-xs leading-snug text-muted">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Tools */}
        <section id="tools" className="scroll-mt-20 border-y border-line bg-surface py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-semibold uppercase tracking-widest text-primary">Popular tools</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Every PDF tool you need, in one place</h2>
              <p className="mt-4 text-base leading-relaxed text-muted">
                Start with a single tool or open the full editor. Every tool runs entirely in your browser and is free to use.
              </p>
            </div>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {TOOLS.map((tool) => (
                <Link
                  key={tool.slug}
                  href={`/tools/${tool.slug}`}
                  className="group relative flex h-full flex-col rounded-2xl border border-line bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-card"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                      <ToolIcon icon={tool.icon} className="size-5" />
                    </span>
                    <div className="flex items-center gap-1.5">
                      {tool.popular ? (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-primary">Popular</span>
                      ) : null}
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-muted">{tool.category}</span>
                    </div>
                  </div>
                  <h3 className="mt-4 text-[17px] font-semibold text-ink">{tool.name}</h3>
                  <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{tool.tagline}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                    Use tool
                    <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              ))}
            </div>
            <div className="mt-10 flex justify-center">
              <Link
                href="/editor"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-ink px-6 text-[15px] font-medium text-white shadow-sm transition-colors hover:bg-slate-800"
              >
                <FileText aria-hidden className="size-5" />
                Open the full PDF editor
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-semibold uppercase tracking-widest text-primary">Features</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">A serious PDF editor that respects your privacy</h2>
              <p className="mt-4 text-base leading-relaxed text-muted">
                Built with PDF.js and pdf-lib, PDFCraft brings the tools you expect from desktop software to a single browser tab.
              </p>
            </div>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => (
                <div key={feature.title} className="rounded-2xl border border-line bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card">
                  <span className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary-soft to-blue-100 text-primary ring-1 ring-blue-100">
                    <feature.icon aria-hidden className="size-5" />
                  </span>
                  <h3 className="mt-4 text-[17px] font-semibold text-ink">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{feature.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="border-y border-line bg-surface py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-semibold uppercase tracking-widest text-primary">How it works</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Three steps. Zero uploads.</h2>
            </div>
            <ol className="mt-12 grid gap-6 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="relative rounded-2xl border border-line bg-white p-6 shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-white shadow-sm shadow-blue-600/25">
                      <step.icon aria-hidden className="size-5" />
                    </span>
                    <span className="text-xs font-bold uppercase tracking-widest text-muted">Step {index + 1}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {[
                { icon: Zap, title: "Instant", body: "No upload or download queues. Processing starts the moment you pick a file." },
                { icon: WifiOff, title: "Works offline", body: "Once the page has loaded, the editor keeps working even without a connection." },
                { icon: FileCheck2, title: "No quality loss", body: "Pages, vectors and existing text stay intact unless you choose redaction or strong compression." },
              ].map((item) => (
                <div key={item.title} className="flex items-start gap-3 rounded-2xl border border-line bg-white px-4 py-4">
                  <item.icon aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div>
                    <p className="text-sm font-semibold text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{item.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Privacy & security */}
        <section id="privacy" className="scroll-mt-20 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-blue-50/60 shadow-card">
              <div className="grid gap-10 p-6 sm:p-10 lg:grid-cols-[1.1fr_1fr] lg:p-14">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100/80 px-3 py-1 text-xs font-semibold text-emerald-800">
                    <ShieldCheck aria-hidden className="size-4" /> Privacy &amp; security
                  </span>
                  <h2 className="mt-5 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Your files never leave your computer</h2>
                  <div className="mt-5 rounded-2xl border border-emerald-200 bg-white/85 p-5 shadow-sm">
                    <p className="text-lg font-semibold leading-relaxed text-emerald-950">
                      Your documents stay on your device. All PDF processing happens locally in your browser.
                    </p>
                  </div>
                  <p className="mt-5 text-sm leading-relaxed text-muted">
                    PDFCraft has no backend for documents. Rendering uses PDF.js in a Web Worker, editing and exporting use pdf-lib and WebAssembly, and
                    encryption uses your browser&apos;s Web Crypto API. Fonts and workers are served as static files from this website.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2">
                    {["No file uploads", "No accounts or emails", "No tracking of document contents", "No ads, no watermarks"].map((item) => (
                      <span key={item} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-medium text-emerald-900">
                        <BadgeCheck aria-hidden className="size-3.5 text-success" /> {item}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex items-center gap-2">
                    <CircleHelp aria-hidden className="size-5 text-primary" />
                    <h3 className="text-base font-semibold text-ink">Honest about what a browser editor can do</h3>
                  </div>
                  <ul className="mt-4 space-y-3.5 text-sm leading-relaxed text-slate-700">
                    <li className="flex gap-2.5">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                      <span>
                        <strong className="font-semibold text-ink">Existing text cannot be reflowed like in Word.</strong> PDF text is positioned glyph by
                        glyph. Editing means adding new text, images, drawings and annotations, plus organizing, rotating, merging and exporting pages.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                      <span>
                        <strong className="font-semibold text-ink">Whiteout only covers content visually.</strong> The text beneath a whiteout box is still
                        in the file. Use <strong className="font-semibold text-ink">Redaction</strong> when content must truly be removed: redacted pages are
                        flattened to images and rebuilt, so hidden text and images no longer exist in the exported PDF.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                      <span>
                        <strong className="font-semibold text-ink">Redaction trade-off:</strong> flattened pages lose selectable text and annotations that
                        existed in the original PDF on that page. Text and objects you add with PDFCraft are drawn on top afterwards.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                      <span>
                        <strong className="font-semibold text-ink">Some PDFs are protected by their authors.</strong> Password-protected PDFs open only when
                        you enter the correct password. Unlock PDF removes protection only when you know the password.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                      <span>
                        <strong className="font-semibold text-ink">Compression results vary.</strong> If a PDF cannot be made smaller we tell you and keep
                        the original file instead of offering a bigger or degraded download.
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-20 border-t border-line bg-surface py-20 sm:py-24">
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <p className="text-sm font-semibold uppercase tracking-widest text-primary">FAQ</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-ink sm:text-4xl">Frequently asked questions</h2>
              <p className="mt-4 text-base leading-relaxed text-muted">Everything you might want to know before dropping your first PDF.</p>
            </div>
            <div className="mt-10 space-y-3">
              {FAQS.map((faq) => (
                <details key={faq.q} className="group rounded-2xl border border-line bg-white px-5 shadow-sm transition-shadow open:shadow-card sm:px-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-[15px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                    {faq.q}
                    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-muted transition-transform duration-200 group-open:rotate-45 group-open:bg-primary-soft group-open:text-primary">
                      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <path d="M8 3v10M3 8h10" />
                      </svg>
                    </span>
                  </summary>
                  <p className="pb-5 pr-8 text-sm leading-relaxed text-muted">{faq.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-blue-600 to-primary-dark px-6 py-12 text-center text-white shadow-pop sm:px-12 sm:py-16">
              <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-white/10 blur-2xl" />
              <div aria-hidden className="pointer-events-none absolute -bottom-20 -left-10 size-64 rounded-full bg-white/10 blur-2xl" />
              <h2 className="relative text-3xl font-bold tracking-tight sm:text-4xl">Ready to edit your PDF?</h2>
              <p className="relative mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-blue-100">
                Drop a file above or open the editor directly. {SITE.name} is free, private and needs no installation.
              </p>
              <div className="relative mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/editor"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 text-[15px] font-semibold text-primary shadow-sm transition-transform hover:-translate-y-0.5"
                >
                  <FileText aria-hidden className="size-5" />
                  Open the editor
                </Link>
                <Link
                  href="#tools"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 text-[15px] font-semibold text-white backdrop-blur transition-colors hover:bg-white/20"
                >
                  Browse all tools
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
