/** Shared PDF-related types used by pure processing modules, the worker and the UI. */

export interface PdfErrorInfo {
  code: PdfErrorCode;
  message: string;
}

export type PdfErrorCode =
  | "INVALID_TYPE"
  | "TOO_LARGE"
  | "EMPTY_FILE"
  | "PASSWORD_REQUIRED"
  | "WRONG_PASSWORD"
  | "CORRUPT_PDF"
  | "ENCRYPTED"
  | "UNSUPPORTED"
  | "EXPORT_FAILED"
  | "NO_PAGES"
  | "UNKNOWN";

/** Geometry needed to map display-space points back into PDF user space. */
export interface ExportPageGeometry {
  /** Total display rotation (base + user delta), clockwise. */
  rotation: number;
  /** Unrotated crop box: x, y, width, height in PDF points. */
  cropBox: [number, number, number, number];
  /** Display size in points (after rotation). */
  displayWidth: number;
  displayHeight: number;
}

export interface EncryptSettings {
  userPassword: string;
  ownerPassword?: string;
  algorithm?: "AES-256" | "AES-128";
  permissions?: {
    printing?: boolean;
    modifying?: boolean;
    copying?: boolean;
    annotating?: boolean;
    fillingForms?: boolean;
    contentAccessibility?: boolean;
    documentAssembly?: boolean;
  };
}

export interface WatermarkSettings {
  text: string;
  fontSize: number;
  color: string;
  opacity: number;
  rotation: number;
  /** 0..1 position on the page (0.5 = center). */
  x: number;
  y: number;
  tile: boolean;
  bold: boolean;
  pages: "all" | number[];
}

export interface PageNumberSettings {
  format: "n" | "n-of-total" | "page-n" | "page-n-of-total";
  position:
    | "bottom-center"
    | "bottom-left"
    | "bottom-right"
    | "top-center"
    | "top-left"
    | "top-right";
  fontSize: number;
  color: string;
  opacity: number;
  margin: number;
  startNumber: number;
  customText: string;
  pages: "all" | number[];
}

export interface CompressSettings {
  /** "light" = structural only, "strong" = also recompress JPEG images. */
  level: "light" | "strong";
  /** JPEG quality 0.3..0.95 for strong mode. */
  imageQuality: number;
  /** Max image dimension in pixels for strong mode. */
  maxImageDimension: number;
  removeMetadata: boolean;
}

export interface CompressResult {
  bytes: Uint8Array;
  originalSize: number;
  newSize: number;
  imagesRecompressed: number;
  imagesSkipped: number;
  notes: string[];
}

export interface ImageInput {
  name: string;
  bytes: Uint8Array;
  mime: string;
  width: number;
  height: number;
}

export interface ImagesToPdfSettings {
  pageSize: "fit" | "a4" | "letter";
  orientation: "auto" | "portrait" | "landscape";
  margin: number;
  quality: number;
}

export interface MetadataFields {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate: string;
  modificationDate: string;
}

export interface OrganizePage {
  /** Index in the source document (undefined for blank pages that are not yet supported here). */
  sourceIndex: number;
}

export interface SplitRange {
  from: number; // 1-based inclusive
  to: number; // 1-based inclusive
  label?: string;
}

export interface SplitOutput {
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}
