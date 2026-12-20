import type { FontFamilyKey, TextAnnotation, TextAlign } from "@/types/editor";

/** Line box height as a multiple of the font size (shared by the on-screen preview and the exporter). */
export const LINE_HEIGHT_FACTOR = 1.2;

/**
 * Baseline offset inside a line box, as a fraction of the font size.
 * Chosen so the PDF baseline lines up with how browsers lay out the same text on screen.
 */
export const BASELINE_FACTOR: Record<FontFamilyKey, number> = {
  inter: 0.965,
  times: 0.94,
  courier: 0.87,
};

export function lineHeightFor(fontSize: number): number {
  return fontSize * LINE_HEIGHT_FACTOR;
}

export function baselineOffsetFor(family: FontFamilyKey, fontSize: number): number {
  return fontSize * (BASELINE_FACTOR[family] ?? 0.95);
}

/** Splits text into lines, keeping empty lines so vertical spacing is preserved. */
export function splitLines(text: string): string[] {
  return text.replace(/\r\n?/g, "\n").split("\n");
}

/** Draws nothing for whitespace-only lines but they still take vertical space. */
export function alignOffset(align: TextAlign, boxWidth: number, lineWidth: number): number {
  if (align === "center") return (boxWidth - lineWidth) / 2;
  if (align === "right") return boxWidth - lineWidth;
  return 0;
}

/** Underline thickness for a given font size. */
export function underlineThicknessFor(fontSize: number): number {
  return Math.max(0.6, fontSize * 0.055);
}

/** Underline vertical offset below the baseline (fraction of font size). */
export const UNDERLINE_DROP_FACTOR = 0.11;

export function textAnnotationColor(ann: Pick<TextAnnotation, "color">): string {
  return ann.color || "#000000";
}
