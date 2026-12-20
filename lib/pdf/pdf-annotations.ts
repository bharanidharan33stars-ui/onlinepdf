import {
  BlendMode,
  LineCapStyle,
  PDFDocument,
  PDFFont,
  PDFImage,
  PDFPage,
  degrees,
  rgb,
  type Color,
} from "@cantoo/pdf-lib";
import type {
  Annotation,
  DrawAnnotation,
  HighlightAnnotation,
  ImageAnnotation,
  RedactionAnnotation,
  ShapeAnnotation,
  SignatureAnnotation,
  TextAnnotation,
  WhiteoutAnnotation,
} from "@/types/editor";
import type { ExportPageGeometry } from "@/types/pdf";
import {
  alignOffset,
  baselineOffsetFor,
  lineHeightFor,
  splitLines,
  UNDERLINE_DROP_FACTOR,
  underlineThicknessFor,
} from "@/lib/editor/text-layout";
import {
  boxToPdfPlacement,
  displayToPdf,
  hexToRgb,
  localBoxPointToPdf,
  normalizeQuarter,
  rotateVectorCW,
} from "./page-mapping";
import type { FontBook } from "./fonts";

export function pdfColor(hex: string): Color {
  const { r, g, b } = hexToRgb(hex);
  return rgb(r, g, b);
}

export interface AnnotationRenderContext {
  doc: PDFDocument;
  page: PDFPage;
  geo: ExportPageGeometry;
  fonts: FontBook;
  /** Embeds (or returns a cached) image for an image / signature annotation. */
  getImage: (annotation: ImageAnnotation | SignatureAnnotation) => Promise<PDFImage>;
  /** Non-fatal warnings collected while drawing (e.g. missing glyphs, bad images). */
  warnings: string[];
}

/** Draws every annotation of one page, in z-order. Redaction rectangles are handled by the caller. */
export async function drawPageAnnotations(
  ctx: AnnotationRenderContext,
  annotations: Annotation[],
): Promise<void> {
  for (const ann of annotations) {
    try {
      await drawAnnotation(ctx, ann);
    } catch (error) {
      // One malformed annotation must not break the whole export.
      const reason = error instanceof Error ? error.message : "unknown error";
      ctx.warnings.push(`Could not export one ${ann.kind} annotation (${reason}).`);
    }
  }
}

export async function drawAnnotation(ctx: AnnotationRenderContext, ann: Annotation): Promise<void> {
  switch (ann.kind) {
    case "text":
      await drawTextAnnotation(ctx, ann);
      break;
    case "image":
    case "signature":
      await drawImageAnnotation(ctx, ann);
      break;
    case "shape":
      drawShapeAnnotation(ctx, ann);
      break;
    case "draw":
      drawFreehandAnnotation(ctx, ann);
      break;
    case "highlight":
      drawHighlightAnnotation(ctx, ann);
      break;
    case "whiteout":
      drawWhiteoutAnnotation(ctx, ann);
      break;
    case "redaction":
      // Should already be burned into the rasterized page; drawing it again is harmless.
      drawRedactionFill(ctx, ann);
      break;
    default:
      break;
  }
}

/* -------------------------------------------------------------------------- */
/*  Text                                                                      */
/* -------------------------------------------------------------------------- */

function fontSupports(font: PDFFont, text: string): boolean {
  const charset = new Set<number>(font.getCharacterSet());
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (!charset.has(cp)) return false;
  }
  return true;
}

async function drawTextAnnotation(ctx: AnnotationRenderContext, ann: TextAnnotation): Promise<void> {
  if (!ann.text || ann.text.length === 0) return;
  const { page, geo, fonts } = ctx;
  const fontSize = Math.max(1, ann.fontSize);
  const lineHeight = lineHeightFor(fontSize);
  let font = await fonts.getTextFont(ann.fontFamily, ann.bold, ann.italic, ann.text);
  const color = pdfColor(ann.color);
  const lines = splitLines(ann.text);
  const angleDeg = normalizeQuarter(geo.rotation) - ann.rotation;
  const block = { x: ann.x, y: ann.y, w: ann.w, h: ann.h, rotation: ann.rotation };
  const center = { x: ann.x + ann.w / 2, y: ann.y + ann.h / 2 };

  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i];
    if (!line || line.trim().length === 0) continue;

    if (!fontSupports(font, line)) {
      // Standard fonts only cover WinAnsi. Prefer embedded Inter, otherwise replace unsupported glyphs.
      const fallback = await fonts.getTextFont("inter", ann.bold, ann.italic, line);
      if (fontSupports(fallback, line)) {
        font = fallback;
      } else {
        const charset = new Set<number>(fallback.getCharacterSet());
        line = Array.from(line)
          .map((ch) => (charset.has(ch.codePointAt(0) ?? 0) ? ch : "?"))
          .join("");
      }
    }

    const lineWidth = font.widthOfTextAtSize(line, fontSize);
    const left = alignOffset(ann.align, ann.w, lineWidth);
    const baseline = i * lineHeight + baselineOffsetFor(ann.fontFamily, fontSize);
    const rel = rotateVectorCW(left - ann.w / 2, baseline - ann.h / 2, ann.rotation);
    const anchor = displayToPdf(geo, center.x + rel.x, center.y + rel.y);

    page.drawText(line, {
      x: anchor.x,
      y: anchor.y,
      size: fontSize,
      font,
      color,
      opacity: ann.opacity,
      rotate: degrees(angleDeg),
    });

    if (ann.underline) {
      const underlineY = baseline + fontSize * UNDERLINE_DROP_FACTOR;
      const start = localBoxPointToPdf(geo, block, left, underlineY);
      const end = localBoxPointToPdf(geo, block, left + lineWidth, underlineY);
      page.drawLine({
        start,
        end,
        thickness: underlineThicknessFor(fontSize),
        color,
        opacity: ann.opacity,
        lineCap: LineCapStyle.Butt,
      });
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  Images & signatures                                                       */
/* -------------------------------------------------------------------------- */

async function drawImageAnnotation(
  ctx: AnnotationRenderContext,
  ann: ImageAnnotation | SignatureAnnotation,
): Promise<void> {
  const image = await ctx.getImage(ann);
  const placement = boxToPdfPlacement(ctx.geo, ann);
  ctx.page.drawImage(image, {
    x: placement.x,
    y: placement.y,
    width: Math.max(1, placement.width),
    height: Math.max(1, placement.height),
    rotate: degrees(placement.angleDeg),
    opacity: ann.opacity,
  });
}

/* -------------------------------------------------------------------------- */
/*  Shapes                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * pdf-lib's drawSvgPath anchors the *top-left* corner of the path's local (y-down)
 * coordinate system at (x, y) before rotating counter-clockwise around that anchor.
 */
function svgPlacement(geo: ExportPageGeometry, box: { x: number; y: number; w: number; h: number; rotation: number }) {
  const angleDeg = normalizeQuarter(geo.rotation) - box.rotation;
  const centerPdf = displayToPdf(geo, box.x + box.w / 2, box.y + box.h / 2);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = box.w / 2;
  const halfH = box.h / 2;
  // Rot(a) * (w/2, -h/2)
  const rx = cos * halfW + sin * halfH;
  const ry = sin * halfW - cos * halfH;
  return { x: centerPdf.x - rx, y: centerPdf.y - ry, angleDeg };
}

/** Converts a point in the shape's local unrotated box (y down, top-left origin) to display coordinates. */
function localToDisplay(
  box: { x: number; y: number; w: number; h: number; rotation: number },
  lx: number,
  ly: number,
): { x: number; y: number } {
  const rel = rotateVectorCW(lx - box.w / 2, ly - box.h / 2, box.rotation);
  return { x: box.x + box.w / 2 + rel.x, y: box.y + box.h / 2 + rel.y };
}

function drawShapeAnnotation(ctx: AnnotationRenderContext, ann: ShapeAnnotation): void {
  const { page, geo } = ctx;
  const opacity = clamp01(ann.opacity);
  const stroke = pdfColor(ann.stroke);
  const fill = ann.fill ? pdfColor(ann.fill) : undefined;
  const strokeWidth = Math.max(0, ann.strokeWidth);

  if (ann.shape === "line" || ann.shape === "arrow") {
    const start = ann.lineDir === "anti" ? { x: 0, y: ann.h } : { x: 0, y: 0 };
    const end = ann.lineDir === "anti" ? { x: ann.w, y: 0 } : { x: ann.w, y: ann.h };
    const p1 = localBoxPointToPdf(geo, ann, start.x, start.y);
    const p2 = localBoxPointToPdf(geo, ann, end.x, end.y);
    page.drawLine({
      start: p1,
      end: p2,
      thickness: Math.max(0.5, strokeWidth),
      color: stroke,
      opacity,
      lineCap: LineCapStyle.Round,
    });
    if (ann.shape === "arrow") {
      drawArrowHead(ctx, ann, start, end, stroke, opacity, strokeWidth);
    }
    return;
  }

  if (ann.shape === "rect") {
    const p = boxToPdfPlacement(geo, ann);
    page.drawRectangle({
      x: p.x,
      y: p.y,
      width: Math.max(0.5, p.width),
      height: Math.max(0.5, p.height),
      rotate: degrees(p.angleDeg),
      color: fill,
      opacity: fill ? opacity : undefined,
      borderColor: strokeWidth > 0 ? stroke : undefined,
      borderWidth: strokeWidth > 0 ? strokeWidth : undefined,
      borderOpacity: strokeWidth > 0 ? opacity : undefined,
    });
    return;
  }

  if (ann.shape === "ellipse") {
    const centerPdf = displayToPdf(geo, ann.x + ann.w / 2, ann.y + ann.h / 2);
    page.drawEllipse({
      x: centerPdf.x,
      y: centerPdf.y,
      xScale: Math.max(0.25, ann.w / 2),
      yScale: Math.max(0.25, ann.h / 2),
      rotate: degrees(normalizeQuarter(geo.rotation) - ann.rotation),
      color: fill,
      opacity: fill ? opacity : undefined,
      borderColor: strokeWidth > 0 ? stroke : undefined,
      borderWidth: strokeWidth > 0 ? strokeWidth : undefined,
      borderOpacity: strokeWidth > 0 ? opacity : undefined,
    });
    return;
  }

  if (ann.shape === "triangle") {
    const w = Math.max(1, ann.w);
    const h = Math.max(1, ann.h);
    const p = svgPlacement(geo, ann);
    page.drawSvgPath(`M ${w / 2} 0 L ${w} ${h} L 0 ${h} Z`, {
      x: p.x,
      y: p.y,
      rotate: degrees(p.angleDeg),
      color: fill,
      opacity: fill ? opacity : undefined,
      borderColor: strokeWidth > 0 ? stroke : undefined,
      borderWidth: strokeWidth > 0 ? strokeWidth : undefined,
      borderOpacity: strokeWidth > 0 ? opacity : undefined,
      borderLineCap: LineCapStyle.Round,
    });
  }
}

function drawArrowHead(
  ctx: AnnotationRenderContext,
  ann: ShapeAnnotation,
  startLocal: { x: number; y: number },
  endLocal: { x: number; y: number },
  color: Color,
  opacity: number,
  strokeWidth: number,
): void {
  const p1 = localToDisplay(ann, startLocal.x, startLocal.y);
  const p2 = localToDisplay(ann, endLocal.x, endLocal.y);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.01) return;
  const headLength = Math.min(length * 0.45, Math.max(10, strokeWidth * 4));
  const headAngle = (28 * Math.PI) / 180;
  const baseAngle = Math.atan2(dy, dx) + Math.PI; // pointing back from the tip
  const tipPdf = displayToPdf(ctx.geo, p2.x, p2.y);
  for (const sign of [-1, 1]) {
    const a = baseAngle + sign * headAngle;
    const wing = displayToPdf(ctx.geo, p2.x + Math.cos(a) * headLength, p2.y + Math.sin(a) * headLength);
    ctx.page.drawLine({
      start: tipPdf,
      end: wing,
      thickness: Math.max(0.5, strokeWidth),
      color,
      opacity,
      lineCap: LineCapStyle.Round,
    });
  }
}

/* -------------------------------------------------------------------------- */
/*  Freehand strokes (pen + highlighter)                                      */
/* -------------------------------------------------------------------------- */

function drawFreehandAnnotation(ctx: AnnotationRenderContext, ann: DrawAnnotation): void {
  const pts = ann.points;
  if (pts.length < 4) return;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const x = pts[i];
    const y = pts[i + 1];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return;
  const w = Math.max(0.01, maxX - minX);
  const h = Math.max(0.01, maxY - minY);
  const box = { x: minX, y: minY, w, h, rotation: 0 };
  const p = svgPlacement(ctx.geo, box);
  let path = "";
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const x = (pts[i] - minX).toFixed(2);
    const y = (pts[i + 1] - minY).toFixed(2);
    path += `${i === 0 ? "M" : "L"} ${x} ${y} `;
  }
  const isHighlighter = ann.tool === "highlighter";
  ctx.page.drawSvgPath(path.trim(), {
    x: p.x,
    y: p.y,
    rotate: degrees(p.angleDeg),
    borderColor: pdfColor(ann.stroke),
    borderWidth: Math.max(0.5, ann.strokeWidth),
    borderOpacity: clamp01(ann.opacity),
    borderLineCap: isHighlighter ? LineCapStyle.Butt : LineCapStyle.Round,
    blendMode: isHighlighter ? BlendMode.Multiply : BlendMode.Normal,
  });
}

/* -------------------------------------------------------------------------- */
/*  Highlights, whiteout, redaction                                           */
/* -------------------------------------------------------------------------- */

function drawHighlightAnnotation(ctx: AnnotationRenderContext, ann: HighlightAnnotation): void {
  const p = boxToPdfPlacement(ctx.geo, ann);
  const color = pdfColor(ann.color);
  ctx.page.drawRectangle({
    x: p.x,
    y: p.y,
    width: Math.max(0.5, p.width),
    height: Math.max(0.5, p.height),
    rotate: degrees(p.angleDeg),
    color,
    opacity: clamp01(ann.opacity),
    blendMode: BlendMode.Multiply,
  });
}

function drawWhiteoutAnnotation(ctx: AnnotationRenderContext, ann: WhiteoutAnnotation): void {
  const p = boxToPdfPlacement(ctx.geo, ann);
  ctx.page.drawRectangle({
    x: p.x,
    y: p.y,
    width: Math.max(0.5, p.width),
    height: Math.max(0.5, p.height),
    rotate: degrees(p.angleDeg),
    color: pdfColor(ann.color || "#FFFFFF"),
    opacity: clamp01(ann.opacity ?? 1),
  });
}

/** Solid fill used for redaction (burned into rasterized pages and drawn for safety). */
export function drawRedactionFill(ctx: AnnotationRenderContext, ann: RedactionAnnotation): void {
  const p = boxToPdfPlacement(ctx.geo, ann);
  ctx.page.drawRectangle({
    x: p.x,
    y: p.y,
    width: Math.max(0.5, p.width),
    height: Math.max(0.5, p.height),
    rotate: degrees(p.angleDeg),
    color: pdfColor(ann.color || "#000000"),
    opacity: 1,
  });
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return Math.min(1, Math.max(0, v));
}
