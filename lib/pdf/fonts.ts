import fontkit from "@cantoo/fontkit";
import { PDFDocument, PDFFont, StandardFonts } from "@cantoo/pdf-lib";
import type { FontFamilyKey } from "@/types/editor";

export type FontVariant = "regular" | "bold" | "italic" | "boldItalic";
export type InterFontSet = Record<FontVariant, Uint8Array>;

export const INTER_FONT_FILES: Record<FontVariant, string> = {
  regular: "Inter-Regular.ttf",
  bold: "Inter-Bold.ttf",
  italic: "Inter-Italic.ttf",
  boldItalic: "Inter-BoldItalic.ttf",
};

export function fontVariantFor(bold: boolean, italic: boolean): FontVariant {
  if (bold && italic) return "boldItalic";
  if (bold) return "bold";
  if (italic) return "italic";
  return "regular";
}

/** Standard (non-embedded) PDF fonts used for Times / Courier and as a last-resort fallback. */
export const STANDARD_FONT_NAMES: Record<FontFamilyKey, Record<FontVariant, StandardFonts>> = {
  inter: {
    regular: StandardFonts.Helvetica,
    bold: StandardFonts.HelveticaBold,
    italic: StandardFonts.HelveticaOblique,
    boldItalic: StandardFonts.HelveticaBoldOblique,
  },
  times: {
    regular: StandardFonts.TimesRoman,
    bold: StandardFonts.TimesRomanBold,
    italic: StandardFonts.TimesRomanItalic,
    boldItalic: StandardFonts.TimesRomanBoldItalic,
  },
  courier: {
    regular: StandardFonts.Courier,
    bold: StandardFonts.CourierBold,
    italic: StandardFonts.CourierOblique,
    boldItalic: StandardFonts.CourierBoldOblique,
  },
};

/**
 * Resolves and caches PDF fonts for a single output document.
 * - Inter is embedded and subsetted from the bundled TTF files (full Unicode).
 * - Times / Courier use the PDF standard fonts for compact output when the text is
 *   representable, and transparently fall back to an embedded font otherwise.
 */
export class FontBook {
  private readonly standardCache = new Map<string, PDFFont>();
  private readonly embeddedCache = new Map<string, PDFFont>();
  private readonly charsetCache = new Map<string, Set<number>>();
  private fontkitRegistered = false;
  private embedFailed = false;

  constructor(
    private readonly doc: PDFDocument,
    private readonly inter?: Partial<InterFontSet>,
  ) {}

  hasInter(): boolean {
    return !!(this.inter && this.inter.regular && this.inter.bold && this.inter.italic && this.inter.boldItalic);
  }

  private async getStandard(name: StandardFonts): Promise<PDFFont> {
    const cached = this.standardCache.get(name);
    if (cached) return cached;
    const font = await this.doc.embedFont(name);
    this.standardCache.set(name, font);
    return font;
  }

  private supportsText(font: PDFFont, text: string): boolean {
    let charset = this.charsetCache.get(font.name);
    if (!charset) {
      charset = new Set<number>(font.getCharacterSet());
      this.charsetCache.set(font.name, charset);
    }
    for (const ch of text) {
      const cp = ch.codePointAt(0);
      if (cp === undefined) continue;
      if (ch === "\n" || ch === "\r" || ch === "\t") continue;
      if (!charset.has(cp)) return false;
    }
    return true;
  }

  private async getInter(variant: FontVariant): Promise<PDFFont | undefined> {
    if (this.embedFailed || !this.inter) return undefined;
    const bytes = this.inter[variant];
    if (!bytes) return undefined;
    const cached = this.embeddedCache.get(variant);
    if (cached) return cached;
    try {
      if (!this.fontkitRegistered) {
        this.doc.registerFontkit(fontkit as unknown as Parameters<PDFDocument["registerFontkit"]>[0]);
        this.fontkitRegistered = true;
      }
      const font = await this.doc.embedFont(bytes, { subset: true });
      this.embeddedCache.set(variant, font);
      return font;
    } catch {
      this.embedFailed = true;
      return undefined;
    }
  }

  private async getInterOrHelvetica(variant: FontVariant): Promise<PDFFont> {
    const inter = await this.getInter(variant);
    if (inter) return inter;
    return this.getStandard(STANDARD_FONT_NAMES.inter[variant]);
  }

  /**
   * Picks the font to use for a text run. Falls back to embedded Inter (then Helvetica)
   * when the requested standard font cannot encode the characters.
   */
  async getTextFont(family: FontFamilyKey, bold: boolean, italic: boolean, text: string): Promise<PDFFont> {
    const variant = fontVariantFor(bold, italic);
    if (family === "inter") {
      return this.getInterOrHelvetica(variant);
    }
    const standard = await this.getStandard(STANDARD_FONT_NAMES[family][variant]);
    if (this.supportsText(standard, text)) return standard;
    return this.getInterOrHelvetica(variant);
  }

  /** Plain standard font lookup (used for watermarks, page numbers, etc.). */
  async getStandardFont(family: FontFamilyKey, bold: boolean, italic: boolean): Promise<PDFFont> {
    const variant = fontVariantFor(bold, italic);
    return this.getStandard(STANDARD_FONT_NAMES[family][variant]);
  }
}
