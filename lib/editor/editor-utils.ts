import type {
  Annotation,
  AnnotationBase,
  BoxAnnotation,
  DrawAnnotation,
  EditorPage,
  FontFamilyKey,
  RotationQuarter,
  ShapeAnnotation,
  TextAnnotation,
} from "@/types/editor";
import { lineHeightFor, splitLines } from "@/lib/editor/text-layout";
import { mod } from "@/lib/utils";
import { rotateCanvasPoint, rotateVectorCW } from "@/lib/pdf/page-mapping";

/** CSS font stacks used for canvas text measurement (concrete families, no CSS variables). */
export const MEASURE_FONT_CSS: Record<FontFamilyKey, string> = {
  inter: '"Inter", "Segoe UI", Arial, sans-serif',
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
};

let measureCanvas: HTMLCanvasElement | null = null;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  if (!measureCanvas) measureCanvas = document.createElement("canvas");
  return measureCanvas.getContext("2d");
}

export function cssFontString(style: {
  fontFamily: FontFamilyKey;
  fontSize: number;
  bold: boolean;
  italic: boolean;
}): string {
  const family = MEASURE_FONT_CSS[style.fontFamily] ?? MEASURE_FONT_CSS.inter;
  return `${style.italic ? "italic " : ""}${style.bold ? "700" : "400"} ${style.fontSize}px ${family}`;
}

/** Measures a single line of text in PDF points using the browser's canvas metrics. */
export function measureLineWidth(
  text: string,
  style: { fontFamily: FontFamilyKey; fontSize: number; bold: boolean; italic: boolean },
): number {
  const ctx = getMeasureContext();
  if (!ctx) return Math.max(0, text.length * style.fontSize * 0.55);
  ctx.font = cssFontString(style);
  return ctx.measureText(text).width;
}

export interface TextBlockMetrics {
  width: number;
  height: number;
  lines: string[];
  lineWidths: number[];
}

/** Computes the natural (unwrapped) box size of a text annotation. */
export function measureTextBlock(
  text: string,
  style: { fontFamily: FontFamilyKey; fontSize: number; bold: boolean; italic: boolean },
): TextBlockMetrics {
  const lines = splitLines(text);
  const lineWidths = lines.map((line) => measureLineWidth(line, style));
  const widest = Math.max(0, ...lineWidths);
  const width = Math.max(style.fontSize * 0.6, Math.ceil(widest * 100) / 100);
  const height = Math.max(1, lines.length) * lineHeightFor(style.fontSize);
  return { width, height, lines, lineWidths };
}

/** Recomputes w/h/fontSize fields of a text annotation after its content or style changed. */
export function resizeTextAnnotation(ann: TextAnnotation): TextAnnotation {
  const metrics = measureTextBlock(ann.text, ann);
  return { ...ann, w: metrics.width, h: metrics.height };
}

export function isBoxAnnotation(ann: Annotation): ann is BoxAnnotation {
  return ann.kind !== "draw";
}

/** Bounding box (unrotated) of an annotation in page display points. */
export function annotationBounds(ann: Annotation): { x: number; y: number; w: number; h: number } {
  if (ann.kind === "draw") {
    const pts = ann.points;
    if (pts.length < 2) return { x: 0, y: 0, w: 0, h: 0 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i + 1 < pts.length; i += 2) {
      minX = Math.min(minX, pts[i]);
      maxX = Math.max(maxX, pts[i]);
      minY = Math.min(minY, pts[i + 1]);
      maxY = Math.max(maxY, pts[i + 1]);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  return { x: ann.x, y: ann.y, w: ann.w, h: ann.h };
}

/** Center of an annotation box in page display coordinates. */
export function annotationCenter(ann: Annotation): { x: number; y: number } {
  const b = annotationBounds(ann);
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** Converts a page display point into the annotation's local unrotated frame (origin at box center). */
export function toAnnotationLocal(ann: BoxAnnotation, px: number, py: number): { x: number; y: number } {
  const cx = ann.x + ann.w / 2;
  const cy = ann.y + ann.h / 2;
  return rotateVectorCW(px - cx, py - cy, -ann.rotation);
}

/** Converts a local point (origin at box center, y down) back into page display coordinates. */
export function fromAnnotationLocal(ann: Pick<AnnotationBase, "x" | "y" | "w" | "h" | "rotation">, lx: number, ly: number): { x: number; y: number } {
  const rel = rotateVectorCW(lx, ly, ann.rotation);
  return { x: ann.x + ann.w / 2 + rel.x, y: ann.y + ann.h / 2 + rel.y };
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Hit-tests an annotation against a point in page display coordinates. */
export function hitTestAnnotation(ann: Annotation, px: number, py: number, pad = 0): boolean {
  if (ann.kind === "draw") {
    const pts = ann.points;
    const tolerance = ann.strokeWidth / 2 + 3 + pad;
    if (pts.length < 2) return false;
    if (pts.length === 2) return Math.hypot(px - pts[0], py - pts[1]) <= tolerance;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      if (distanceToSegment(px, py, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]) <= tolerance) return true;
    }
    return false;
  }
  const local = toAnnotationLocal(ann, px, py);
  return Math.abs(local.x) <= ann.w / 2 + pad && Math.abs(local.y) <= ann.h / 2 + pad;
}

/** Returns the topmost annotation at a point on a page (annotations later in the list are on top). */
export function hitTestTopmost(
  annotations: Annotation[],
  pageId: string,
  px: number,
  py: number,
  pad = 0,
): Annotation | null {
  for (let i = annotations.length - 1; i >= 0; i -= 1) {
    const ann = annotations[i];
    if (ann.pageId !== pageId) continue;
    if (hitTestAnnotation(ann, px, py, pad)) return ann;
  }
  return null;
}

/** Translates an annotation by (dx, dy) in page display points. */
export function translateAnnotation<T extends Annotation>(ann: T, dx: number, dy: number): T {
  if (ann.kind === "draw") {
    const points = ann.points.map((value, index) => value + (index % 2 === 0 ? dx : dy));
    return { ...ann, points } as T;
  }
  return { ...ann, x: ann.x + dx, y: ann.y + dy } as T;
}

/**
 * Transforms annotations of a page after the page is rotated clockwise by `delta` degrees.
 * `oldWidth` / `oldHeight` are the page's display dimensions before the rotation.
 * Annotations are stored in display space, so they rotate along with the page content.
 */
export function rotateAnnotationsOnPage(
  annotations: Annotation[],
  pageId: string,
  delta: RotationQuarter,
  oldWidth: number,
  oldHeight: number,
): Annotation[] {
  if (delta === 0) return annotations;
  return annotations.map((ann) => {
    if (ann.pageId !== pageId) return ann;
    if (ann.kind === "draw") {
      const points = ann.points.slice();
      for (let i = 0; i + 1 < points.length; i += 2) {
        const p = rotateCanvasPoint(points[i], points[i + 1], oldWidth, oldHeight, delta);
        points[i] = p.x;
        points[i + 1] = p.y;
      }
      return { ...ann, points };
    }
    const cx = ann.x + ann.w / 2;
    const cy = ann.y + ann.h / 2;
    const nc = rotateCanvasPoint(cx, cy, oldWidth, oldHeight, delta);
    const rotation = mod(ann.rotation + delta, 360);
    return { ...ann, x: nc.x - ann.w / 2, y: nc.y - ann.h / 2, rotation };
  });
}

/** Deep-enough copy of an annotation (draw point arrays are duplicated). */
export function cloneAnnotation<T extends Annotation>(ann: T): T {
  if (ann.kind === "draw") return { ...ann, points: ann.points.slice() } as T;
  return { ...ann };
}

/** Clones an annotation with a fresh id and an optional new page id. */
export function duplicateAnnotation<T extends Annotation>(ann: T, newId: string, pageId?: string): T {
  const copy = cloneAnnotation(ann);
  copy.id = newId;
  if (pageId) copy.pageId = pageId;
  return copy;
}

/** Whether a text annotation's local coordinates are inside its box (used for double-click editing). */
export function isTextAnnotation(ann: Annotation | null | undefined): ann is TextAnnotation {
  return !!ann && ann.kind === "text";
}

/** Human readable label for an annotation kind. */
export function annotationKindLabel(kind: Annotation["kind"]): string {
  switch (kind) {
    case "text":
      return "Text";
    case "image":
      return "Image";
    case "signature":
      return "Signature";
    case "shape":
      return "Shape";
    case "draw":
      return "Drawing";
    case "highlight":
      return "Highlight";
    case "whiteout":
      return "Whiteout";
    case "redaction":
      return "Redaction";
    default:
      return "Object";
  }
}

/** Creates default shape annotation values for a given tool setting. */
export function shapeStartsAsLine(kind: ShapeAnnotation["shape"]): boolean {
  return kind === "line" || kind === "arrow";
}

/** Keeps a moved annotation at least partially inside the page. */
export function clampAnnotationPosition<T extends Annotation>(ann: T, pageWidth: number, pageHeight: number): T {
  const b = annotationBounds(ann);
  const margin = 12;
  const minVisibleX = Math.min(margin, b.w / 2);
  const minVisibleY = Math.min(margin, b.h / 2);
  const minX = -b.w + minVisibleX;
  const maxX = pageWidth - minVisibleX;
  const minY = -b.h + minVisibleY;
  const maxY = pageHeight - minVisibleY;
  const targetX = Math.max(minX, Math.min(maxX, b.x));
  const targetY = Math.max(minY, Math.min(maxY, b.y));
  const dx = targetX - b.x;
  const dy = targetY - b.y;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return ann;
  return translateAnnotation(ann, dx, dy);
}

/** Width / height of a page in display orientation. */
export function pageDisplayDimensions(page: EditorPage): { width: number; height: number } {
  const total = mod(page.baseRotation + page.rotation, 360);
  return total % 180 === 0 ? { width: page.width, height: page.height } : { width: page.height, height: page.width };
}

/** Rescales a box annotation so its top-left stays fixed and its size matches (w, h). */
export function resizeAnnotation<T extends Annotation>(ann: T, w: number, h: number): T {
  if (ann.kind === "draw") return ann;
  return { ...ann, w, h } as T;
}

/** Draw annotation bounds helper usable by the properties panel. */
export function drawAnnotationBounds(ann: DrawAnnotation): { x: number; y: number; w: number; h: number } {
  return annotationBounds(ann);
}
