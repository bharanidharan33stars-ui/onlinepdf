/**
 * JSON-LD structured data builders. Everything here is static, truthful
 * information about the product (no fake ratings or reviews).
 */
import { SITE } from "@/lib/config";
import type { ToolMeta } from "@/lib/tools/registry";

export type SchemaObject = Record<string, unknown>;

const BASE = SITE.url.replace(/\/$/, "");

export function siteUrl(path = "/"): string {
  return `${BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

const FREE_OFFER = {
  "@type": "Offer",
  price: "0",
  priceCurrency: "USD",
} as const;

/** Site-level identity, rendered on every page. */
export function websiteSchema(): SchemaObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE.name,
    url: siteUrl("/"),
    description: SITE.description,
    inLanguage: "en",
  };
}

const APP_FEATURES = [
  "Edit and annotate PDFs in the browser",
  "Merge, split, compress, rotate and organize PDF pages",
  "Add text, images, shapes, signatures and highlights",
  "Protect or unlock PDFs with a password",
  "Convert images to PDF and PDF pages to PNG or JPG",
];

/** The PDF editor application itself (homepage + /editor). */
export function webApplicationSchema(): SchemaObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE.name,
    url: siteUrl("/"),
    description: SITE.description,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires JavaScript and a modern browser",
    isAccessibleForFree: true,
    offers: FREE_OFFER,
    featureList: APP_FEATURES,
  };
}

export function editorSchema(): SchemaObject {
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: `${SITE.name} PDF Editor`,
    url: siteUrl("/editor/"),
    description: "Edit, annotate, organize and export PDF files directly in your browser.",
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    isAccessibleForFree: true,
    offers: FREE_OFFER,
  };
}

/** FAQPage markup built from the same questions rendered on the page. */
export function faqPageSchema(faqs: readonly { q: string; a: string }[]): SchemaObject {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: { "@type": "Answer", text: faq.a },
    })),
  };
}

/** One standalone tool page. */
export function toolSchema(tool: ToolMeta): SchemaObject {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: `${tool.name} - ${SITE.name}`,
    url: siteUrl(`/tools/${tool.slug}/`),
    description: tool.description,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    isAccessibleForFree: true,
    offers: FREE_OFFER,
    featureList: tool.highlights,
    isPartOf: { "@type": "WebSite", name: SITE.name, url: siteUrl("/") },
  };
}

export function breadcrumbSchema(tool: ToolMeta): SchemaObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl("/") },
      { "@type": "ListItem", position: 2, name: tool.name, item: siteUrl(`/tools/${tool.slug}/`) },
    ],
  };
}
