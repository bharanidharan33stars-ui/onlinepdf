"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { LoadedPageInfo } from "@/lib/pdf/pdf-loader";
import { describePdfError } from "@/lib/pdf/errors";
import { openPdfWithPassword, validatePdfFile } from "@/lib/pdf/pdf-loader";

export interface LoadedPdfSource {
  file: File;
  bytes: Uint8Array;
  /** Password used to open the document, when it was encrypted. */
  password?: string;
  doc: PDFDocumentProxy;
  numPages: number;
  pages: LoadedPageInfo[];
  /** Releases the PDF.js document and worker resources. */
  destroy: () => Promise<void>;
}

export interface PasswordPromptState {
  file: File;
  message: string;
  wrong: boolean;
}

/**
 * Shared state for single-PDF tools: validates the file, opens it with PDF.js, handles
 * password prompts, keeps the loaded document alive and destroys it when replaced/unmounted.
 */
export function useSinglePdf() {
  const [source, setSource] = useState<LoadedPdfSource | null>(null);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passwordPrompt, setPasswordPrompt] = useState<PasswordPromptState | null>(null);
  const [loadId, setLoadId] = useState(0);
  const sourceRef = useRef<LoadedPdfSource | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      const current = sourceRef.current;
      sourceRef.current = null;
      if (current) void current.destroy().catch(() => undefined);
    };
  }, []);

  const load = useCallback(async (file: File, password?: string): Promise<boolean> => {
    setLoading(true);
    setError(null);
    setStage("Reading file…");
    try {
      const bytes = await validatePdfFile(file);
      if (!aliveRef.current) return false;
      setStage("Opening PDF…");
      const loaded = await openPdfWithPassword(bytes, password);
      if (!aliveRef.current) {
        void loaded.destroy().catch(() => undefined);
        return false;
      }
      const previous = sourceRef.current;
      const next: LoadedPdfSource = {
        file,
        bytes,
        password: password || undefined,
        doc: loaded.doc,
        numPages: loaded.numPages,
        pages: loaded.pages,
        destroy: loaded.destroy,
      };
      sourceRef.current = next;
      setSource(next);
      setPasswordPrompt(null);
      setLoading(false);
      setStage(null);
      setLoadId((n) => n + 1);
      if (previous) void previous.destroy().catch(() => undefined);
      return true;
    } catch (err) {
      const info = describePdfError(err);
      if (!aliveRef.current) return false;
      if (info.code === "PASSWORD_REQUIRED" || info.code === "WRONG_PASSWORD") {
        setPasswordPrompt({ file, message: info.message, wrong: info.code === "WRONG_PASSWORD" });
      } else {
        setPasswordPrompt(null);
        setError(info.message);
      }
      setLoading(false);
      setStage(null);
      return false;
    }
  }, []);

  const handleFiles = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (file) void load(file);
    },
    [load],
  );

  const submitPassword = useCallback(
    (password: string) => {
      if (!passwordPrompt) return;
      void load(passwordPrompt.file, password);
    },
    [load, passwordPrompt],
  );

  const cancelPassword = useCallback(() => setPasswordPrompt(null), []);

  const reset = useCallback(() => {
    const current = sourceRef.current;
    sourceRef.current = null;
    setSource(null);
    setError(null);
    setPasswordPrompt(null);
    setLoading(false);
    setStage(null);
    if (current) void current.destroy().catch(() => undefined);
  }, []);

  return { source, loadId, loading, stage, error, setError, passwordPrompt, submitPassword, cancelPassword, load, handleFiles, reset };
}
