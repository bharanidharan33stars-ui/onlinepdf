import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SITE } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — Edit PDF Files Online for Free`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: [
    "pdf editor",
    "edit pdf online",
    "free pdf editor",
    "merge pdf",
    "split pdf",
    "compress pdf",
    "pdf tools",
    "client-side pdf",
    "private pdf editor",
  ],
  authors: [{ name: SITE.name }],
  openGraph: {
    type: "website",
    siteName: SITE.name,
    title: `${SITE.name} — Edit PDF Files Online for Free`,
    description: SITE.description,
    url: SITE.url,
  },
  twitter: {
    card: "summary",
    title: `${SITE.name} — Edit PDF Files Online for Free`,
    description: SITE.description,
  },
  robots: { index: true, follow: true },
  // Google Search Console ownership verification (HTML tag method).
  verification: { google: "v1DwxdLPQUWNjrfMxSZKcApdOfqpFxOgwVTNin4U4fU" },
};

export const viewport: Viewport = {
  themeColor: "#2563EB",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-white text-ink antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
