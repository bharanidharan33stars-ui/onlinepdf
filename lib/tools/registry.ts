/** Central registry of all standalone tools. Used for navigation, the homepage, tool pages and SEO. */

export type ToolIconKey =
  | "merge"
  | "split"
  | "compress"
  | "rotate"
  | "delete-pages"
  | "extract-pages"
  | "reorder-pages"
  | "page-numbers"
  | "watermark"
  | "images-to-pdf"
  | "pdf-to-jpg"
  | "pdf-to-png"
  | "protect"
  | "unlock"
  | "metadata";

export type ToolCategory = "Organize" | "Convert" | "Optimize" | "Secure" | "Edit";

export interface ToolMeta {
  slug: string;
  name: string;
  /** Short label used in compact navigation. */
  shortName: string;
  tagline: string;
  description: string;
  icon: ToolIconKey;
  category: ToolCategory;
  popular?: boolean;
  /** Extra route aliases that render the same tool. */
  aliases?: string[];
  /** Three-step explanation shown on the tool page. */
  steps: [string, string, string];
  /** Short bullets describing what the tool does and does not do. */
  highlights: string[];
}

export const TOOLS: ToolMeta[] = [
  {
    slug: "merge-pdf",
    name: "Merge PDF",
    shortName: "Merge",
    tagline: "Combine several PDF files into one document, in the order you choose.",
    description:
      "Merge two or more PDF files into a single document. Reorder files before merging — everything happens locally in your browser, so your files never leave your device.",
    icon: "merge",
    category: "Organize",
    popular: true,
    steps: ["Add two or more PDF files", "Drag to set the order", "Merge and download the combined PDF"],
    highlights: ["Combines complete PDFs, keeping every page", "Supports password-protected files when you provide the password", "Nothing is uploaded"],
  },
  {
    slug: "split-pdf",
    name: "Split PDF",
    shortName: "Split",
    tagline: "Split a PDF into separate documents by page ranges, every N pages, or single pages.",
    description:
      "Split a PDF into multiple files by page ranges, extract every Nth page, or separate each page into its own PDF. Pick the option that fits and download the results.",
    icon: "split",
    category: "Organize",
    popular: true,
    steps: ["Add your PDF", "Choose ranges, every N pages or single pages", "Download each file or all of them"],
    highlights: ["Custom page ranges such as 1-3, 5, 8-10", "Every N pages or one file per page", "Original page sizes and rotation are preserved"],
  },
  {
    slug: "compress-pdf",
    name: "Compress PDF",
    shortName: "Compress",
    tagline: "Reduce PDF file size with structural optimization and optional JPEG recompression.",
    description:
      "Shrink PDF files directly in your browser. Light optimization rewrites the file structure losslessly; strong optimization also re-encodes embedded JPEG images. You always see the before/after size before downloading.",
    icon: "compress",
    category: "Optimize",
    popular: true,
    steps: ["Add your PDF", "Pick light or strong optimization", "Compare sizes and download the smaller file"],
    highlights: ["Honest results: if a file cannot shrink, the original is kept", "Text and vector graphics are never rasterized", "Strong mode re-encodes JPEG images at your chosen quality"],
  },
  {
    slug: "pdf-to-jpg",
    name: "PDF to JPG",
    shortName: "PDF → JPG",
    tagline: "Convert PDF pages into high-quality JPG images.",
    description:
      "Turn each page of a PDF into a JPG image. Choose the resolution and which pages to convert, then download images individually or all at once. Conversion runs entirely on your device.",
    icon: "pdf-to-jpg",
    category: "Convert",
    popular: true,
    steps: ["Add your PDF", "Choose pages and resolution", "Download the JPG images"],
    highlights: ["Up to 3× resolution (≈216 DPI)", "Convert all pages or just the ones you pick", "Runs locally using PDF.js"],
  },
  {
    slug: "pdf-to-png",
    name: "PDF to PNG",
    shortName: "PDF → PNG",
    tagline: "Convert PDF pages into lossless PNG images.",
    description:
      "Convert PDF pages to PNG images with crisp text and graphics. Select pages, pick a resolution and download the PNGs — no upload, no account, no watermark.",
    icon: "pdf-to-png",
    category: "Convert",
    popular: true,
    steps: ["Add your PDF", "Pick pages and resolution", "Download the PNG images"],
    highlights: ["Lossless PNG output", "Transparent-free, clean white page background", "All processing stays in your browser"],
  },
  {
    slug: "protect-pdf",
    name: "Protect PDF",
    shortName: "Protect",
    tagline: "Add password protection and permissions with AES encryption.",
    description:
      "Encrypt a PDF with a password using AES-256 or AES-128. Optionally set an owner password and restrict printing, copying or editing. Encryption is performed locally in your browser.",
    icon: "protect",
    category: "Secure",
    popular: true,
    steps: ["Add your PDF", "Set a password and permissions", "Download the encrypted PDF"],
    highlights: ["AES-256 or AES-128 encryption", "Optional owner password and permission flags", "Passwords are never sent anywhere"],
  },
  {
    slug: "images-to-pdf",
    name: "JPG to PDF",
    shortName: "Image → PDF",
    tagline: "Convert JPG and PNG images into a single PDF document.",
    description:
      "Combine JPG and PNG images into one PDF. Choose the page size (A4, Letter or fit to image), orientation and margins, and reorder images before converting. Everything happens on your device.",
    icon: "images-to-pdf",
    category: "Convert",
    popular: true,
    aliases: ["jpg-to-pdf", "png-to-pdf"],
    steps: ["Add your JPG or PNG images", "Arrange order and page options", "Create and download the PDF"],
    highlights: ["Combines JPG and PNG images in one document", "Page size A4, US Letter or fit to image", "No image uploads"],
  },
  {
    slug: "rotate-pdf",
    name: "Rotate PDF",
    shortName: "Rotate",
    tagline: "Rotate one, several or all pages and save the result.",
    description:
      "Rotate pages in a PDF by 90°, 180° or 270°. Rotate individual pages or the whole document and download the fixed file. Page rotation is stored non-destructively in the PDF.",
    icon: "rotate",
    category: "Organize",
    steps: ["Add your PDF", "Rotate pages left or right", "Save and download the rotated PDF"],
    highlights: ["Rotate individual pages or all pages at once", "Non-destructive: original content is untouched", "Works with already-rotated pages"],
  },
  {
    slug: "delete-pdf-pages",
    name: "Delete PDF Pages",
    shortName: "Delete Pages",
    tagline: "Remove unwanted pages from a PDF and save the rest.",
    description:
      "Select the pages you no longer need and delete them from your PDF. The remaining pages keep their original size, rotation and order. At least one page always remains.",
    icon: "delete-pages",
    category: "Organize",
    popular: true,
    steps: ["Add your PDF", "Select the pages to remove", "Delete and download the new PDF"],
    highlights: ["Visual page selection with thumbnails", "Keeps the order and rotation of remaining pages", "Cannot accidentally delete every page"],
  },
  {
    slug: "extract-pdf-pages",
    name: "Extract PDF Pages",
    shortName: "Extract Pages",
    tagline: "Create a new PDF from just the pages you select.",
    description:
      "Pick the pages you want and save them as a brand-new PDF. Perfect for pulling out a chapter, a form or a few key pages without changing the original file.",
    icon: "extract-pages",
    category: "Organize",
    steps: ["Add your PDF", "Select the pages to keep", "Extract and download the new PDF"],
    highlights: ["Builds a new document from selected pages", "Original file stays untouched on your device", "Page sizes and rotation are preserved"],
  },
  {
    slug: "reorder-pdf-pages",
    name: "Reorder PDF Pages",
    shortName: "Reorder Pages",
    tagline: "Rearrange pages into the right order with drag and drop.",
    description:
      "Change the page order of your PDF. Drag pages into place or use the arrow buttons, optionally reverse the whole document, then save the reorganized file.",
    icon: "reorder-pages",
    category: "Organize",
    steps: ["Add your PDF", "Drag pages or use the arrows to rearrange", "Download the reordered PDF"],
    highlights: ["Drag and drop, arrow buttons and reverse-all", "Annotations and links travel with their page", "All processing is local"],
  },
  {
    slug: "add-page-numbers",
    name: "Add Page Numbers",
    shortName: "Page Numbers",
    tagline: "Insert page numbers in any position and format.",
    description:
      "Add page numbers to a PDF with your choice of format (1, 1 / 10, Page 1, Page 1 of 10), position, font size, color, margin and starting number.",
    icon: "page-numbers",
    category: "Edit",
    steps: ["Add your PDF", "Choose format, position and style", "Download the numbered PDF"],
    highlights: ["Six page positions", "Custom starting number and prefix text", "Uses the embedded Inter font for a clean look"],
  },
  {
    slug: "add-watermark",
    name: "Add Watermark",
    shortName: "Watermark",
    tagline: "Stamp text watermarks on your PDF pages — diagonal or tiled.",
    description:
      "Protect or brand your PDF with a text watermark. Control the text, size, color, opacity, angle and position, or tile it across the page. Optionally limit it to specific pages.",
    icon: "watermark",
    category: "Edit",
    popular: true,
    steps: ["Add your PDF", "Style your watermark and choose pages", "Download the watermarked PDF"],
    highlights: ["Diagonal, horizontal or tiled watermarks", "Adjustable opacity, color, size and position", "Apply to all pages or a page selection"],
  },
  {
    slug: "unlock-pdf",
    name: "Unlock PDF",
    shortName: "Unlock",
    tagline: "Remove password protection from a PDF you own.",
    description:
      "Remove the password from a PDF when you know the password. The file is decrypted locally in your browser and saved without encryption so you can open it freely.",
    icon: "unlock",
    category: "Secure",
    steps: ["Add the protected PDF", "Enter its password", "Download the unlocked PDF"],
    highlights: ["Works with AES and RC4 protected PDFs", "You must know the password — nothing is cracked or guessed", "The unlocked file is saved with a clean structure"],
  },
  {
    slug: "pdf-metadata",
    name: "PDF Metadata Editor",
    shortName: "Metadata",
    tagline: "View and edit the title, author, subject, keywords and dates of a PDF.",
    description:
      "Inspect and edit document properties such as title, author, subject, keywords, creator and dates. Save the updated metadata into your PDF locally.",
    icon: "metadata",
    category: "Edit",
    steps: ["Add your PDF", "Edit the document properties", "Save and download the updated PDF"],
    highlights: ["Edit title, author, subject, keywords, creator and dates", "Existing values are loaded automatically", "Updates the PDF information dictionary"],
  },
];

const TOOL_MAP = new Map<string, ToolMeta>();
for (const tool of TOOLS) {
  TOOL_MAP.set(tool.slug, tool);
  for (const alias of tool.aliases ?? []) TOOL_MAP.set(alias, tool);
}

export function getTool(slug: string): ToolMeta | undefined {
  return TOOL_MAP.get(slug);
}

export function getToolBySlugOrAlias(slug: string): ToolMeta | undefined {
  return TOOL_MAP.get(slug);
}

export const POPULAR_TOOLS = TOOLS.filter((t) => t.popular);

export const TOOL_CATEGORIES: ToolCategory[] = ["Organize", "Convert", "Optimize", "Edit", "Secure"];

export function toolsByCategory(category: ToolCategory): ToolMeta[] {
  return TOOLS.filter((t) => t.category === category);
}

export function relatedTools(tool: ToolMeta, limit = 4): ToolMeta[] {
  const sameCategory = TOOLS.filter((t) => t.slug !== tool.slug && t.category === tool.category);
  const others = TOOLS.filter((t) => t.slug !== tool.slug && t.category !== tool.category && t.popular);
  return [...sameCategory, ...others].slice(0, limit);
}
