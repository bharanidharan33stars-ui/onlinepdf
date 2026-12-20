import type { PDFDocument, PDFPage } from "@cantoo/pdf-lib";

export type PagePlanItem =
  | { kind: "existing"; page: PDFPage }
  | { kind: "copy"; from: PDFDocument; index: number }
  | { kind: "blank"; size: [number, number] };

function pageKey(page: PDFPage): string {
  return `${page.ref.objectNumber}:${page.ref.generationNumber}`;
}

/**
 * Moves a page inside the page tree without deleting the page object.
 * (pdf-lib's removePage deletes the underlying object, so it cannot be used for reordering.)
 */
export function movePageInPlace(doc: PDFDocument, from: number, to: number): void {
  if (from === to) return;
  const ref = doc.getPage(from).ref;
  doc.catalog.removeLeafNode(from);
  doc.catalog.insertLeafNode(ref, to);
  invalidatePageCache(doc);
}

function invalidatePageCache(doc: PDFDocument): void {
  const cache = (doc as unknown as { pageCache?: { invalidate: () => void } }).pageCache;
  cache?.invalidate();
}

/**
 * Rebuilds the page order of `doc` according to `plan`.
 *
 * - pages already in `doc` can be kept (once each) via `existing`
 * - pages from any document (including `doc` itself) can be copied via `copy`
 * - blank pages can be appended via `blank`
 * - original pages that are not referenced by the plan are removed
 *
 * `copy` items are snapshotted before the page tree is mutated, so indices always refer
 * to the document as it was when this function was called.
 */
export async function rebuildPageOrder(doc: PDFDocument, plan: PagePlanItem[]): Promise<PDFPage[]> {
  if (plan.length === 0) throw new Error("A PDF must contain at least one page.");

  const initialPages = doc.getPages();
  const usedInitial = new Set<string>();
  for (const item of plan) {
    if (item.kind === "existing") usedInitial.add(pageKey(item.page));
  }
  const hasExisting = usedInitial.size > 0;

  // 1. Snapshot copies first (their indices refer to the untouched documents).
  const copies: PDFPage[] = [];
  for (const item of plan) {
    if (item.kind === "copy") {
      const [copied] = await doc.copyPages(item.from, [item.index]);
      copies.push(copied);
    }
  }

  // 2. Remove original pages that are not needed. Keep one as a placeholder when no
  //    original page survives, so the page tree is never empty while inserting.
  let placeholderIndex = -1;
  for (let i = initialPages.length - 1; i >= 0; i -= 1) {
    if (usedInitial.has(pageKey(initialPages[i]))) continue;
    if (!hasExisting && placeholderIndex === -1) {
      // Candidate placeholder: only keep it if we already removed everything else.
      placeholderIndex = i;
      continue;
    }
    doc.removePage(i);
    if (placeholderIndex > i) placeholderIndex -= 1;
  }

  // 3. Append copies, blank pages and collect the target page objects in plan order.
  let copyIndex = 0;
  const targets: PDFPage[] = [];
  for (const item of plan) {
    if (item.kind === "existing") {
      targets.push(item.page);
    } else if (item.kind === "blank") {
      targets.push(doc.addPage(item.size));
    } else {
      const page = copies[copyIndex];
      copyIndex += 1;
      doc.insertPage(doc.getPageCount(), page);
      targets.push(page);
    }
  }

  // Remove the placeholder (if one was kept) now that real pages exist.
  if (placeholderIndex >= 0) {
    doc.removePage(0);
  }

  // 4. Reorder into the requested sequence.
  const targetKeys = targets.map(pageKey);
  for (let i = 0; i < targetKeys.length; i += 1) {
    const pages = doc.getPages();
    if (pages.length !== targetKeys.length) {
      throw new Error("Page count mismatch while arranging pages.");
    }
    if (pageKey(pages[i]) === targetKeys[i]) continue;
    const from = pages.findIndex((p, idx) => idx > i && pageKey(p) === targetKeys[i]);
    if (from < 0) throw new Error("Unable to reorder pages.");
    movePageInPlace(doc, from, i);
  }

  return doc.getPages();
}
