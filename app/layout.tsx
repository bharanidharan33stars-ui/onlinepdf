
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SITE } from "@/lib/config";
import { websiteSchema } from "@/lib/seo";
import { JsonLd } from "@/components/seo/json-ld";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),

  title: {
    default: `${SITE.name} — Free Online PDF Tools`,
    template: `%s | ${SITE.name}`,
  },

  description:
    "Edit, merge, split, compress and manage PDF files online for free. Fast, secure and private PDF tools that work directly in your browser.",

  applicationName: SITE.name,

  keywords: [
    "free online pdf tools",
    "pdf editor",
    "edit pdf online",
    "free pdf editor",
    "merge pdf",
    "split pdf",
    "compress pdf",
    "pdf tools",
    "online pdf converter",
    "private pdf editor",
  ],

  authors: [{ name: SITE.name }],

  openGraph: {
    type: "website",
    siteName: SITE.name,
    title: `${SITE.name} — Free Online PDF Tools`,
    description:
      "Free online PDF tools to edit, merge, split and compress PDF files.",
    url: SITE.url,
  },

  twitter: {
    card: "summary",
    title: `${SITE.name} — Free Online PDF Tools`,
    description:
      "Edit, merge, split and compress PDF files online for free.",
  },

  robots: {
    index: true,
    follow: true,
  },

  // Google Search Console verification
  verification: {
    google: "v1DwxdLPQUWNjrfMxSZKcApdOfqpFxOgwVTNin4U4fU",
  },
};

export const viewport: Viewport = {
  themeColor: "#2563EB",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-white text-ink antialiased">
        {children}
        <JsonLd data={websiteSchema()} />
        <Analytics />
      </body>
    </html>
  );
}
