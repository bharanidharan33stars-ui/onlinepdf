import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

interface RegisteredSource {
  doc: PDFDocumentProxy;
  destroy: () => Promise<void>;
}

/**
 * Keeps live PDF.js document proxies outside of React state and history snapshots.
 * Proxies are registered when a PDF is opened and destroyed when it is replaced or closed.
 */
const documents = new Map<string, RegisteredSource>();

export function registerSource(id: string, doc: PDFDocumentProxy, destroy?: () => Promise<void>): void {
  const previous = documents.get(id);
  const release = destroy ?? (() => Promise.resolve());
  documents.set(id, { doc, destroy: release });
  if (previous && previous.doc !== doc) {
    void previous.destroy().catch(() => undefined);
  }
}

export function getSourceDocument(id: string): PDFDocumentProxy | null {
  return documents.get(id)?.doc ?? null;
}

export function unregisterSource(id: string): void {
  const entry = documents.get(id);
  if (!entry) return;
  documents.delete(id);
  void entry.destroy().catch(() => undefined);
}

/** Destroys and forgets every registered document. */
export function clearSources(): void {
  for (const [id, entry] of documents) {
    documents.delete(id);
    void entry.destroy().catch(() => undefined);
  }
}

/** Loads a page proxy from a registered source. Returns null when the source is gone. */
export async function loadSourcePage(sourceId: string, sourceIndex: number): Promise<PDFPageProxy | null> {
  const entry = documents.get(sourceId);
  if (!entry) return null;
  try {
    return await entry.doc.getPage(sourceIndex + 1);
  } catch {
    return null;
  }
}

export function getRegisteredSourceIds(): string[] {
  return [...documents.keys()];
}
