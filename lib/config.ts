/**
 * Central application configuration. Change values here to tune limits and defaults.
 */

export const SITE = {
  name: "PDFCraft",
  tagline: "Free client-side PDF editor & toolkit",
  description:
    "Edit, organize, annotate and manage PDF documents directly in your browser. No uploads. No registration. Completely free.",
  url: "https://onlinepdffree.vercel.app",
} as const;

/** Maximum size of a PDF a user can open, in megabytes. */
export const MAX_FILE_SIZE_MB = 150;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

/** Maximum size of an image that can be inserted into a document, in megabytes. */
export const MAX_IMAGE_SIZE_MB = 25;
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024;

/** Maximum size of an uploaded signature image, in megabytes. */
export const MAX_SIGNATURE_SIZE_MB = 5;

export const ACCEPTED_PDF_MIME = "application/pdf";
export const ACCEPTED_PDF_EXTENSIONS = [".pdf"] as const;
export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg"] as const;
export const ACCEPTED_IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg"] as const;

/** Static assets (served from /public). */
export const PDF_WORKER_PATH = "/pdf.worker.min.mjs";
export const FONT_BASE_PATH = "/fonts";

/** Editor zoom limits and steps. */
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 4;
export const ZOOM_STEP = 0.1;

/** Thumbnail width in CSS pixels. */
export const THUMBNAIL_WIDTH = 132;
/** Page gap in the editor scroll area, in CSS pixels. */
export const PAGE_GAP_PX = 24;
/** Horizontal + vertical padding around pages inside the scroll container, in CSS pixels. */
export const CANVAS_PADDING_PX = 32;

/** Undo history limit (number of snapshots). */
export const HISTORY_LIMIT = 80;

/** Rendering guards: never allocate a canvas bigger than this many pixels. */
export const MAX_CANVAS_PIXELS = 16_777_216; // 4096 x 4096
export const MAX_CANVAS_DIMENSION = 8192;

/** Resolution (in PDF points -> pixels multiplier) used when rasterizing pages for output. */
export const PDF_TO_IMAGE_SCALE = 2; // ~144 DPI
/** Resolution used for secure redaction rasterization. */
export const REDACTION_RASTER_SCALE = 2; // ~144 DPI

/** Rendering cancellation: after zoom stops changing for this many ms, re-render crisp canvases. */
export const ZOOM_DEBOUNCE_MS = 140;
/** Delay before re-rendering a page canvas at the new scale after scroll stops. */
export const RENDER_DEBOUNCE_MS = 80;
/** Root margin for IntersectionObserver-based lazy page rendering. */
export const LAZY_RENDER_MARGIN = "800px 0px";

/** Default page dimensions (A4) in points for blank pages. */
export const A4_PAGE = { width: 595.28, height: 841.89 } as const;

/** Default text tool settings. */
export const DEFAULT_FONT_SIZE = 16;
export const MIN_FONT_SIZE = 6;
export const MAX_FONT_SIZE = 144;
export const DEFAULT_TEXT_COLOR = "#0F172A";

/** Hex color palette used across pickers. */
export const COLOR_SWATCHES = [
  "#000000",
  "#0F172A",
  "#475569",
  "#94A3B8",
  "#FFFFFF",
  "#DC2626",
  "#EA580C",
  "#F59E0B",
  "#FDE047",
  "#16A34A",
  "#0D9488",
  "#2563EB",
  "#1E40AF",
  "#7C3AED",
  "#DB2777",
] as const;

export const HIGHLIGHT_SWATCHES = [
  "#FDE047",
  "#86EFAC",
  "#93C5FD",
  "#F9A8D4",
  "#FDBA74",
  "#C4B5FD",
] as const;

/** Font families offered in the text tool. */
export const FONT_FAMILIES = [
  {
    key: "inter",
    label: "Inter (sans-serif)",
    css: 'var(--font-inter), "Inter", "Segoe UI", Arial, sans-serif',
    pdfKind: "embedded",
    variants: {
      regular: "Inter-Regular.ttf",
      bold: "Inter-Bold.ttf",
      italic: "Inter-Italic.ttf",
      boldItalic: "Inter-BoldItalic.ttf",
    },
  },
  {
    key: "times",
    label: "Times (serif)",
    css: '"Times New Roman", Times, "Liberation Serif", serif',
    pdfKind: "standard",
    standard: {
      regular: "TimesRoman",
      bold: "TimesRomanBold",
      italic: "TimesRomanItalic",
      boldItalic: "TimesRomanBoldItalic",
    },
  },
  {
    key: "courier",
    label: "Courier (monospace)",
    css: '"Courier New", Courier, "Liberation Mono", monospace',
    pdfKind: "standard",
    standard: {
      regular: "Courier",
      bold: "CourierBold",
      italic: "CourierOblique",
      boldItalic: "CourierBoldOblique",
    },
  },
] as const;

export type FontFamilyConfig = (typeof FONT_FAMILIES)[number];

export function getFontFamily(key: string): FontFamilyConfig {
  return FONT_FAMILIES.find((f) => f.key === key) ?? FONT_FAMILIES[0];
}
