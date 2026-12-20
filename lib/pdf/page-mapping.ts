import type { EditorPage, RotationQuarter } from "@/types/editor";
import type { ExportPageGeometry } from "@/types/pdf";

/** Normalizes an arbitrary angle to one of 0/90/180/270. */
export function normalizeQuarter(deg: number): RotationQuarter {
  const q = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  return q as RotationQuarter;
}

/** Total display rotation of a page (rotation baked into the source page + user delta). */
export function totalPageRotation(page: Pick<EditorPage, "baseRotation" | "rotation">): RotationQuarter {
  return normalizeQuarter(page.baseRotation + page.rotation);
}

/** Display size of a page in points after its total rotation is applied. */
export function pageDisplaySize(page: Pick<EditorPage, "width" | "height" | "baseRotation" | "rotation">): {
  width: number;
  height: number;
} {
  const rotation = totalPageRotation(page);
  return rotation % 180 === 0
    ? { width: page.width, height: page.height }
    : { width: page.height, height: page.width };
}

/** Builds the geometry record used by the exporter to map display points back to PDF space. */
export function toExportGeometry(
  page: Pick<EditorPage, "width" | "height" | "baseRotation" | "rotation" | "cropBox">,
): ExportPageGeometry {
  const rotation = totalPageRotation(page);
  const display = pageDisplaySize(page);
  return {
    rotation,
    cropBox: [page.cropBox[0], page.cropBox[1], page.cropBox[2], page.cropBox[3]],
    displayWidth: display.width,
    displayHeight: display.height,
  };
}

/**
 * Converts a point in page display space (top-left origin, y down, rotated page)
 * into PDF user space (bottom-left origin, y up), honouring the crop box offset.
 */
export function displayToPdf(geo: ExportPageGeometry, dx: number, dy: number): { x: number; y: number } {
  const [cx, cy, cw, ch] = geo.cropBox;
  switch (normalizeQuarter(geo.rotation)) {
    case 90:
      return { x: cx + dy, y: cy + dx };
    case 180:
      return { x: cx + cw - dx, y: cy + dy };
    case 270:
      return { x: cx + cw - dy, y: cy + ch - dx };
    default:
      return { x: cx + dx, y: cy + ch - dy };
  }
}

/** Rotates a local vector (rx, ry) clockwise by deg degrees in a y-down coordinate system. */
export function rotateVectorCW(rx: number, ry: number, deg: number): { x: number; y: number } {
  if (!deg) return { x: rx, y: ry };
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: rx * cos - ry * sin, y: rx * sin + ry * cos };
}

/** Rotates a point clockwise by deg degrees around (cx, cy) in a y-down coordinate system. */
export function rotatePointCW(x: number, y: number, cx: number, cy: number, deg: number): { x: number; y: number } {
  const v = rotateVectorCW(x - cx, y - cy, deg);
  return { x: cx + v.x, y: cy + v.y };
}

/** Rotates a point clockwise around the center of a W x H display canvas (quarter turns). */
export function rotateCanvasPoint(x: number, y: number, canvasW: number, canvasH: number, delta: number): { x: number; y: number } {
  switch (normalizeQuarter(delta)) {
    case 90:
      return { x: canvasH - y, y: x };
    case 180:
      return { x: canvasW - x, y: canvasH - y };
    case 270:
      return { x: y, y: canvasW - x };
    default:
      return { x, y };
  }
}

/** Display size after a quarter-turn delta. */
export function rotatedCanvasSize(canvasW: number, canvasH: number, delta: number): { width: number; height: number } {
  return normalizeQuarter(delta) % 180 === 0 ? { width: canvasW, height: canvasH } : { width: canvasH, height: canvasW };
}

export interface BoxLike {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
}

export interface PdfPlacement {
  /** Anchor passed to pdf-lib (bottom-left of the unrotated box, before pdf-lib rotates it). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** pdf-lib rotation in degrees (counter-clockwise positive) = pageRotation - objectRotation. */
  angleDeg: number;
}

/**
 * Computes the pdf-lib placement for a rotated box (images, rectangles, SVG shapes).
 * pdf-lib rotates the box counter-clockwise around its lower-left anchor; on a page that
 * is displayed rotated clockwise by R, an object with clockwise rotation θ in display
 * space corresponds to a pdf-lib rotation of R - θ.
 */
export function boxToPdfPlacement(geo: ExportPageGeometry, box: BoxLike): PdfPlacement {
  const R = normalizeQuarter(geo.rotation);
  const angleDeg = R - box.rotation;
  const centerDisplay = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const centerPdf = displayToPdf(geo, centerDisplay.x, centerDisplay.y);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = box.w / 2;
  const halfH = box.h / 2;
  // Rot(a) * (w/2, h/2) with Rot(a) = [[cos, -sin], [sin, cos]]
  const rx = cos * halfW - sin * halfH;
  const ry = sin * halfW + cos * halfH;
  return {
    x: centerPdf.x - rx,
    y: centerPdf.y - ry,
    width: box.w,
    height: box.h,
    angleDeg,
  };
}

/**
 * Maps a point given in the object's local unrotated box (origin top-left, y down)
 * to PDF user space, applying the object's own rotation around its center and
 * the page rotation / crop offset.
 */
export function localBoxPointToPdf(geo: ExportPageGeometry, box: BoxLike, localX: number, localY: number): { x: number; y: number } {
  const centerDisplay = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const rel = rotateVectorCW(localX - box.w / 2, localY - box.h / 2, box.rotation);
  return displayToPdf(geo, centerDisplay.x + rel.x, centerDisplay.y + rel.y);
}

/** Converts a color hex string to pdf-lib RGB (0..1). */
export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let value = (hex || "#000000").trim().replace("#", "");
  if (value.length === 3) {
    value = value
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(value)) return { r: 0, g: 0, b: 0 };
  return {
    r: parseInt(value.slice(0, 2), 16) / 255,
    g: parseInt(value.slice(2, 4), 16) / 255,
    b: parseInt(value.slice(4, 6), 16) / 255,
  };
}
