/**
 * Core editor domain types.
 *
 * Coordinate system
 * -----------------
 * Every annotation is stored in "display space" of the page it belongs to:
 *   - origin at the top-left corner of the page as displayed (after page rotation)
 *   - units are PDF points (1/72 inch), independent of the current zoom level
 *   - x grows to the right, y grows downward
 * The page's own rotation is stored separately on the page. When exporting,
 * annotations are mapped back into unrotated PDF user space (see lib/pdf/page-mapping.ts).
 */

export type RotationQuarter = 0 | 90 | 180 | 270;

export type FontFamilyKey = "inter" | "times" | "courier";
export type TextAlign = "left" | "center" | "right";

export type ShapeKind = "rect" | "ellipse" | "triangle" | "line" | "arrow";
export type DrawTool = "pen" | "highlighter";

export interface AnnotationBase {
  id: string;
  pageId: string;
  /** Top-left corner of the unrotated bounding box, in page display points. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Clockwise rotation in degrees around the box center. */
  rotation: number;
  /** 0..1 */
  opacity: number;
}

export interface TextAnnotation extends AnnotationBase {
  kind: "text";
  text: string;
  fontFamily: FontFamilyKey;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  align: TextAlign;
}

export interface ImageAnnotation extends AnnotationBase {
  kind: "image";
  /** Data URL (PNG/JPEG). Kept in memory only, never uploaded. */
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  name: string;
}

export interface SignatureAnnotation extends AnnotationBase {
  kind: "signature";
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  name: string;
}

export interface ShapeAnnotation extends AnnotationBase {
  kind: "shape";
  shape: ShapeKind;
  stroke: string;
  strokeWidth: number;
  /** null means no fill. */
  fill: string | null;
  /**
   * Direction of the diagonal for line/arrow shapes:
   * "main" = top-left -> bottom-right (\), "anti" = bottom-left -> top-right (/).
   */
  lineDir: "main" | "anti";
}

export interface DrawAnnotation {
  id: string;
  pageId: string;
  kind: "draw";
  tool: DrawTool;
  /** Flat list of absolute page display points: [x0, y0, x1, y1, ...]. */
  points: number[];
  stroke: string;
  strokeWidth: number;
  opacity: number;
}

export interface HighlightAnnotation extends AnnotationBase {
  kind: "highlight";
  color: string;
  /** "text" when created from a real text selection, "rect" for manual rectangular highlights. */
  source: "text" | "rect";
  /** Rectangles produced by the same text selection share a group id (undo removes them together). */
  groupId?: string;
}

/** Visual-only cover. Underlying PDF content is NOT removed. */
export interface WhiteoutAnnotation extends AnnotationBase {
  kind: "whiteout";
  color: string;
}

/**
 * Secure redaction. Pages containing a redaction are rasterized at export time and
 * rebuilt as an image-only page, which genuinely removes the covered text/images.
 */
export interface RedactionAnnotation extends AnnotationBase {
  kind: "redaction";
  color: string;
}

export type BoxAnnotation =
  | TextAnnotation
  | ImageAnnotation
  | SignatureAnnotation
  | ShapeAnnotation
  | HighlightAnnotation
  | WhiteoutAnnotation
  | RedactionAnnotation;

export type Annotation = BoxAnnotation | DrawAnnotation;

export type AnnotationKind = Annotation["kind"];

export interface EditorPage {
  id: string;
  /** Identifies the source PDF ("main" for the opened document). */
  sourceId: string;
  /** Zero-based page index inside the source PDF. */
  sourceIndex: number;
  /** Extra clockwise rotation applied by the user (0 | 90 | 180 | 270). */
  rotation: RotationQuarter;
  /** Unrotated crop-box size in points. */
  width: number;
  height: number;
  /** Rotation baked into the source page. */
  baseRotation: RotationQuarter;
  /** Crop box of the source page: [x, y, width, height] in PDF user space. */
  cropBox: [number, number, number, number];
}

export type ActiveTool =
  | "select"
  | "text"
  | "image"
  | "signature"
  | "pen"
  | "highlighter"
  | "shape"
  | "highlight"
  | "whiteout"
  | "redaction"
  | "eraser";

export interface ToolSettings {
  text: {
    fontFamily: FontFamilyKey;
    fontSize: number;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    color: string;
    align: TextAlign;
    opacity: number;
  };
  shape: {
    kind: ShapeKind;
    stroke: string;
    strokeWidth: number;
    fill: string | null;
    opacity: number;
  };
  draw: {
    penColor: string;
    penWidth: number;
    penOpacity: number;
    highlighterColor: string;
    highlighterWidth: number;
    highlighterOpacity: number;
  };
  highlight: {
    color: string;
    opacity: number;
    mode: "text" | "rect";
  };
  whiteout: { color: string };
  redaction: { color: string };
}

/** Serializable part of the editor document — this is what history snapshots store. */
export interface DocumentSnapshot {
  pages: EditorPage[];
  annotations: Annotation[];
}

/** Alias used by the worker protocol for export snapshots. */
export type EditorSnapshot = DocumentSnapshot;

export interface HistoryEntry {
  label: string;
  snapshot: DocumentSnapshot;
}

export interface PageHighlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Metadata about a loaded source PDF (main document or an inserted PDF). */
export interface PdfSourceInfo {
  id: string;
  name: string;
  size: number;
  numPages: number;
}
