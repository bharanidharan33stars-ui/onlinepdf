import type { PdfErrorCode, PdfErrorInfo } from "@/types/pdf";

/** Error type carrying a stable machine-readable code. */
export class PdfAppError extends Error {
  code: PdfErrorCode;
  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = "PdfAppError";
    this.code = code;
  }
}

/** Converts arbitrary errors (pdf-lib, PDF.js, DOM) into a clear, user-facing message. */
export function describePdfError(error: unknown): PdfErrorInfo {
  if (error instanceof PdfAppError) return { code: error.code, message: error.message };
  if (error && typeof error === "object") {
    const e = error as { name?: string; code?: string | number; message?: string };
    const name = e.name ?? "";
    const message = e.message ?? "";
    if (
      name === "PasswordException" ||
      name === "EncryptedPDFError" ||
      /is encrypted\.|password/i.test(message) ||
      /EncryptedPDFError/.test(message)
    ) {
      if (/incorrect|invalid|wrong/i.test(message)) {
        return { code: "WRONG_PASSWORD", message: "Incorrect password. Please try again." };
      }
      return { code: "PASSWORD_REQUIRED", message: "This PDF is password-protected. Enter its password to open it." };
    }
    if (name === "InvalidPDFException") {
      return {
        code: "CORRUPT_PDF",
        message: "This file is not a valid PDF or appears to be corrupted and cannot be opened.",
      };
    }
    if (name === "FormatError") {
      return {
        code: "CORRUPT_PDF",
        message: "This PDF is malformed or corrupted and could not be processed.",
      };
    }
    if (name === "AbortException") {
      return { code: "UNKNOWN", message: "The operation was cancelled." };
    }
    if (message) return { code: "UNKNOWN", message };
  }
  return { code: "UNKNOWN", message: "Something went wrong while processing this PDF. Please try again." };
}

/** Reads a readable message from an unknown error. */
export function errorMessage(error: unknown, fallback = "Something went wrong."): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}
