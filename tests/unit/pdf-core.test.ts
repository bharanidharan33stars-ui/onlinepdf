import { describe, expect, it } from "vitest";
import { PDFDocument } from "@cantoo/pdf-lib";
import { buildExportPdf, loadPdfLibDocument } from "@/lib/pdf/export-core";
import { pageDisplaySize, totalPageRotation } from "@/lib/pdf/page-mapping";
import {
  addPageNumbers,
  addWatermark,
  deletePdfPages,
  extractPdfPages,
  imagesToPdf,
  mergePdfs,
  organizePdfPages,
  protectPdf,
  readMetadata,
  reversePdfPages,
  rotatePdfPages,
  splitPdf,
  unlockPdf,
  writeMetadata,
} from "@/lib/pdf/operations";
import { compressPdf } from "@/lib/pdf/compress";
import type { Annotation, EditorPage } from "@/types/editor";
import type { EncryptSettings, PageNumberSettings, WatermarkSettings } from "@/types/pdf";
import {
  editorPagesFromPdf,
  extractPdfText,
  jpegDataUrl,
  loadInterFontsNode,
  makePng,
  makeSamplePdf,
  pngDataUrl,
  tinyJpegBytes,
} from "./helpers";

const interFonts = loadInterFontsNode();

describe("editor export (buildExportPdf)", () => {
  it("embeds text, images, signatures, shapes, drawings and highlights and preserves page order", async () => {
    const main = await makeSamplePdf(3, { label: "Main" });
    const pages = await editorPagesFromPdf(main);

    const annotations: Annotation[] = [
      {
        id: "t1", pageId: "p1", kind: "text", x: 40, y: 40, w: 160, h: 22, rotation: 0, opacity: 1,
        text: "Hello Edited World", fontFamily: "inter", fontSize: 18, bold: true, italic: false,
        underline: true, color: "#DC2626", align: "left",
      },
      {
        id: "t2", pageId: "p1", kind: "text", x: 200, y: 300, w: 150, h: 44, rotation: 15, opacity: 0.8,
        text: "Rotated\ntwo lines", fontFamily: "times", fontSize: 14, bold: false, italic: true,
        underline: false, color: "#2563EB", align: "center",
      },
      {
        id: "i1", pageId: "p2", kind: "image", x: 30, y: 30, w: 120, h: 60, rotation: 20, opacity: 1,
        src: pngDataUrl(80, 40), naturalWidth: 80, naturalHeight: 40, name: "photo.png",
      },
      {
        id: "i2", pageId: "p2", kind: "signature", x: 60, y: 200, w: 100, h: 30, rotation: 0, opacity: 1,
        src: jpegDataUrl(), naturalWidth: 1, naturalHeight: 1, name: "signature.jpg",
      },
      {
        id: "s1", pageId: "p3", kind: "shape", shape: "rect", x: 20, y: 20, w: 100, h: 50, rotation: 0,
        opacity: 0.5, stroke: "#16A34A", strokeWidth: 3, fill: "#FDE047", lineDir: "main",
      },
      {
        id: "s2", pageId: "p3", kind: "shape", shape: "ellipse", x: 140, y: 20, w: 90, h: 60, rotation: 0,
        opacity: 1, stroke: "#0F172A", strokeWidth: 2, fill: null, lineDir: "main",
      },
      {
        id: "s3", pageId: "p3", kind: "shape", shape: "triangle", x: 20, y: 100, w: 80, h: 70, rotation: 10,
        opacity: 0.9, stroke: "#1E40AF", strokeWidth: 2, fill: "#93C5FD", lineDir: "main",
      },
      {
        id: "s4", pageId: "p3", kind: "shape", shape: "line", x: 120, y: 110, w: 100, h: 60, rotation: 0,
        opacity: 1, stroke: "#DC2626", strokeWidth: 2, fill: null, lineDir: "anti",
      },
      {
        id: "s5", pageId: "p3", kind: "shape", shape: "arrow", x: 120, y: 200, w: 100, h: 60, rotation: 0,
        opacity: 1, stroke: "#7C3AED", strokeWidth: 3, fill: null, lineDir: "main",
      },
      {
        id: "d1", pageId: "p3", kind: "draw", tool: "pen", points: [40, 300, 60, 320, 90, 310, 120, 350],
        stroke: "#2563EB", strokeWidth: 3, opacity: 1,
      },
      {
        id: "d2", pageId: "p3", kind: "draw", tool: "highlighter", points: [40, 380, 200, 380, 260, 384],
        stroke: "#FDE047", strokeWidth: 14, opacity: 0.4,
      },
      {
        id: "h1", pageId: "p1", kind: "highlight", x: 20, y: 55, w: 130, h: 16, rotation: 0, opacity: 0.4,
        color: "#FDE047", source: "text", groupId: "g1",
      },
      {
        id: "w1", pageId: "p2", kind: "whiteout", x: 20, y: 330, w: 120, h: 30, rotation: 0, opacity: 1,
        color: "#FFFFFF",
      },
    ];

    const result = await buildExportPdf(
      {
        main: { bytes: main, name: "main.pdf" },
        sources: {},
        pages,
        annotations,
        redactions: [],
        interFonts,
      },
      () => undefined,
    );

    expect(result.bytes.byteLength).toBeGreaterThan(1000);
    expect(result.redactedPageCount).toBe(0);

    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getPageCount()).toBe(3);
    expect(reopened.getPage(0).getSize()).toMatchObject({ width: 300, height: 420 });
    expect(reopened.getTitle()).toBe("Main PDF");

    const text = await extractPdfText(result.bytes);
    expect(text.pageCount).toBe(3);
    expect(text.pages[0]).toContain("SOURCE PAGE 1");
    expect(text.pages[0]).toContain("Hello Edited World");
    expect(text.pages[0]).toContain("Rotated");
    expect(text.pages[0]).toContain("two lines");
    expect(text.pages[2]).toContain("SOURCE PAGE 3");
  });

  it("handles page reorder, deletion, duplication, blank pages, rotation and inserted PDF pages", async () => {
    const main = await makeSamplePdf(3, { label: "Main" });
    const other = await makeSamplePdf(2, { label: "Other" });
    const mainPages = await editorPagesFromPdf(main);
    const otherPages = await editorPagesFromPdf(other, "inserted1");

    const blank: EditorPage = {
      id: "blank1", sourceId: "blank", sourceIndex: -1, rotation: 90, width: 400, height: 300,
      baseRotation: 0, cropBox: [0, 0, 400, 300],
    };
    const rotatedCopy: EditorPage = { ...mainPages[1], id: "dup2", rotation: 90 };
    const pages: EditorPage[] = [
      mainPages[2], // page 3 first
      rotatedCopy, // original page 2 rotated +90 (base 0 => total 90)
      otherPages[1], // inserted PDF page 2
      blank, // blank landscape display (400x300 rotated 90 => 300 wide x 400 tall)
      mainPages[0], // page 1 (original page 2 deleted, page 3 moved)
    ];

    const annotations: Annotation[] = [
      {
        id: "ta", pageId: mainPages[2].id, kind: "text", x: 30, y: 30, w: 120, h: 20, rotation: 0, opacity: 1,
        text: "ON FORMER PAGE 3", fontFamily: "inter", fontSize: 14, bold: false, italic: false,
        underline: false, color: "#0F172A", align: "left",
      },
      {
        id: "tb", pageId: rotatedCopy.id, kind: "text", x: 20, y: 30, w: 140, h: 20, rotation: 0, opacity: 1,
        text: "RIGHTSIDE UP", fontFamily: "inter", fontSize: 12, bold: false, italic: false,
        underline: false, color: "#0F172A", align: "left",
      },
      {
        id: "tc", pageId: blank.id, kind: "text", x: 30, y: 40, w: 140, h: 20, rotation: 0, opacity: 1,
        text: "BLANK PAGE TEXT", fontFamily: "inter", fontSize: 14, bold: false, italic: false,
        underline: false, color: "#0F172A", align: "left",
      },
      {
        id: "td", pageId: otherPages[1].id, kind: "text", x: 30, y: 60, w: 140, h: 20, rotation: 0, opacity: 1,
        text: "INSERTED EDIT", fontFamily: "inter", fontSize: 14, bold: false, italic: false,
        underline: false, color: "#0F172A", align: "left",
      },
    ];

    expect(totalPageRotation(rotatedCopy)).toBe(90);
    expect(pageDisplaySize(blank)).toEqual({ width: 300, height: 400 });

    const result = await buildExportPdf({
      main: { bytes: main, name: "main.pdf" },
      sources: { inserted1: { bytes: other, name: "other.pdf" } },
      pages,
      annotations,
      redactions: [],
      interFonts,
    });

    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getPageCount()).toBe(5);
    const sizes = reopened.getPages().map((p) => Math.round(p.getSize().width) + "x" + Math.round(p.getSize().height));
    expect(sizes).toEqual(["380x480", "340x450", "340x450", "400x300", "300x420"]);
    // rotations: former page 3 (0), rotated copy (90), inserted page (0), blank (90), page 1 (0)
    expect(reopened.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90, 0, 90, 0]);
    // blank page: pdf-lib reports unrotated size 400x300 with /Rotate 90

    const text = await extractPdfText(result.bytes);
    expect(text.pages[0]).toContain("SOURCE PAGE 3");
    expect(text.pages[0]).toContain("ON FORMER PAGE 3");
    expect(text.pages[1]).toContain("SOURCE PAGE 2");
    expect(text.pages[1]).toContain("RIGHTSIDE UP");
    expect(text.pages[2]).toContain("Other body text on page 2");
    expect(text.pages[2]).toContain("INSERTED EDIT");
    expect(text.pages[3]).toContain("BLANK PAGE TEXT");
    expect(text.pages[4]).toContain("SOURCE PAGE 1");
    // Page 3 was moved (not copied) and page 2 was kept once as the rotated copy.
    expect(text.text.split("SOURCE PAGE 3").length - 1).toBe(1);
    expect(text.text.split("Main body text on page 2").length - 1).toBe(1);
  });

  it("exports a subset of pages and duplicates the same source page twice", async () => {
    const main = await makeSamplePdf(3, { label: "Main" });
    const pages = await editorPagesFromPdf(main);
    const dup: EditorPage = { ...pages[0], id: "copy-of-1" };
    const result = await buildExportPdf({
      main: { bytes: main, name: "main.pdf" },
      sources: {},
      pages: [pages[0], dup],
      annotations: [],
      redactions: [],
    });
    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getPageCount()).toBe(2);
    const text = await extractPdfText(result.bytes);
    expect(text.pages[0]).toContain("SOURCE PAGE 1");
    expect(text.pages[1]).toContain("SOURCE PAGE 1");
    expect(text.text).not.toContain("SOURCE PAGE 2");
  });

  it("replaces redacted pages with rasterized image-only pages (removing underlying text)", async () => {
    const main = await makeSamplePdf(2, { label: "Main" });
    const pages = await editorPagesFromPdf(main);
    // Simulate the raster produced on the main thread: a JPEG of the page with the redaction burned in.
    const rasterPng = makePng(200, 280, [250, 250, 250, 255]);
    const doc = await PDFDocument.create();
    const img = await doc.embedPng(rasterPng);
    const p = doc.addPage([300, 420]);
    p.drawImage(img, { x: 0, y: 0, width: 300, height: 420 });
    const jpegBytes = tinyJpegBytes();

    const result = await buildExportPdf({
      main: { bytes: main, name: "main.pdf" },
      sources: {},
      pages,
      annotations: [
        {
          id: "r1", pageId: "p1", kind: "redaction", x: 20, y: 50, w: 150, h: 30, rotation: 0, opacity: 1, color: "#000000",
        },
        {
          id: "t-after", pageId: "p1", kind: "text", x: 40, y: 300, w: 140, h: 20, rotation: 0, opacity: 1,
          text: "ADDED AFTER REDACTION", fontFamily: "inter", fontSize: 12, bold: false, italic: false,
          underline: false, color: "#0F172A", align: "left",
        },
      ],
      redactions: [{ pageId: "p1", jpeg: jpegBytes, widthPts: 300, heightPts: 420 }],
      interFonts,
    });

    expect(result.redactedPageCount).toBe(1);
    const text = await extractPdfText(result.bytes);
    // Page 1 no longer contains its original text (it is an image now) but still has annotations drawn on top.
    expect(text.pages[0]).not.toContain("SOURCE PAGE 1");
    expect(text.pages[0]).toContain("ADDED AFTER REDACTION");
    expect(text.pages[1]).toContain("SOURCE PAGE 2");
  });

  it("throws when asked to export zero pages", async () => {
    const main = await makeSamplePdf(1);
    await expect(
      buildExportPdf({ main: { bytes: main, name: "a.pdf" }, sources: {}, pages: [], annotations: [], redactions: [] }),
    ).rejects.toThrow(/No pages/i);
  });

  it("handles text on a page whose source already carries a 90° rotation", async () => {
    const main = await makeSamplePdf(1, { label: "Rot", rotations: { 0: 90 } });
    const pages = await editorPagesFromPdf(main);
    expect(pages[0].baseRotation).toBe(90);
    const result = await buildExportPdf({
      main: { bytes: main, name: "r.pdf" },
      sources: {},
      pages,
      annotations: [
        {
          id: "t", pageId: "p1", kind: "text", x: 20, y: 30, w: 150, h: 20, rotation: 0, opacity: 1,
          text: "UPRIGHT ON ROTATED SOURCE", fontFamily: "inter", fontSize: 12, bold: false, italic: false,
          underline: false, color: "#0F172A", align: "left",
        },
      ],
      redactions: [],
      interFonts,
    });
    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getPage(0).getRotation().angle).toBe(90);
    const text = await extractPdfText(result.bytes);
    expect(text.pages[0]).toContain("UPRIGHT ON ROTATED SOURCE");
  });

  it("supports passphrase-encrypted output (AES-256)", async () => {
    const main = await makeSamplePdf(1);
    const pages = await editorPagesFromPdf(main);
    const result = await buildExportPdf({
      main: { bytes: main, name: "s.pdf" },
      sources: {},
      pages,
      annotations: [],
      redactions: [],
      encrypt: { userPassword: "open-sesame", ownerPassword: "owner-pass" },
    });
    await expect(PDFDocument.load(result.bytes)).rejects.toThrow();
    const unlocked = await PDFDocument.load(result.bytes, { password: "open-sesame" });
    expect(unlocked.getPageCount()).toBe(1);
  });
});

describe("page operations", () => {
  it("rotates only selected pages and normalizes angles", async () => {
    const src = await makeSamplePdf(3);
    const out = await rotatePdfPages(src, { delta: 90, pageIndices: [0, 2] });
    const doc = await PDFDocument.load(out);
    expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([90, 0, 90]);
    const out2 = await rotatePdfPages(out, { delta: -90, pageIndices: [0] });
    const doc2 = await PDFDocument.load(out2);
    expect(doc2.getPages().map((p) => p.getRotation().angle)).toEqual([0, 0, 90]);
  });

  it("deletes pages and refuses to delete all pages", async () => {
    const src = await makeSamplePdf(4, { label: "Del" });
    const out = await deletePdfPages(src, { pageIndices: [1, 3] });
    const text = await extractPdfText(out);
    expect(text.pageCount).toBe(2);
    expect(text.pages[0]).toContain("SOURCE PAGE 1");
    expect(text.pages[1]).toContain("SOURCE PAGE 3");
    await expect(deletePdfPages(src, { pageIndices: [0, 1, 2, 3] })).rejects.toThrow(/every page/i);
  });

  it("extracts pages in the requested order", async () => {
    const src = await makeSamplePdf(4);
    const out = await extractPdfPages(src, { pageIndices: [3, 0] });
    const text = await extractPdfText(out);
    expect(text.pageCount).toBe(2);
    expect(text.pages[0]).toContain("SOURCE PAGE 4");
    expect(text.pages[1]).toContain("SOURCE PAGE 1");
  });

  it("organizes pages with deletions, reordering and duplication", async () => {
    const src = await makeSamplePdf(4);
    const out = await organizePdfPages(src, { order: [2, 0, 0, 3] });
    const text = await extractPdfText(out);
    expect(text.pageCount).toBe(4);
    expect(text.pages[0]).toContain("SOURCE PAGE 3");
    expect(text.pages[1]).toContain("SOURCE PAGE 1");
    expect(text.pages[2]).toContain("SOURCE PAGE 1");
    expect(text.pages[3]).toContain("SOURCE PAGE 4");
    expect(text.text).not.toContain("SOURCE PAGE 2");
  });

  it("reverses page order", async () => {
    const src = await makeSamplePdf(3);
    const out = await reversePdfPages(src);
    const text = await extractPdfText(out);
    expect(text.pages[0]).toContain("SOURCE PAGE 3");
    expect(text.pages[2]).toContain("SOURCE PAGE 1");
  });

  it("handles a document where every original page is replaced (extract all via copies)", async () => {
    const src = await makeSamplePdf(3);
    const out = await organizePdfPages(src, { order: [2, 1, 0] });
    const text = await extractPdfText(out);
    expect(text.pages[0]).toContain("SOURCE PAGE 3");
    expect(text.pages[2]).toContain("SOURCE PAGE 1");
  });
});

describe("merge & split", () => {
  it("merges PDFs in order", async () => {
    const a = await makeSamplePdf(2, { label: "A" });
    const b = await makeSamplePdf(3, { label: "B" });
    const out = await mergePdfs([
      { name: "a.pdf", bytes: a },
      { name: "b.pdf", bytes: b },
    ]);
    const text = await extractPdfText(out);
    expect(text.pageCount).toBe(5);
    expect(text.pages[0]).toContain("A body text");
    expect(text.pages[2]).toContain("B body text on page 1");
    expect(text.pages[4]).toContain("B body text on page 3");
  });

  it("splits a PDF by ranges", async () => {
    const src = await makeSamplePdf(5);
    const outputs = await splitPdf(src, {
      baseName: "doc",
      ranges: [
        { from: 1, to: 2 },
        { from: 3, to: 5 },
      ],
    });
    expect(outputs).toHaveLength(2);
    expect(outputs[0].name).toBe("doc-pages-1-2.pdf");
    expect(outputs[1].name).toBe("doc-pages-3-5.pdf");
    const t0 = await extractPdfText(outputs[0].bytes);
    const t1 = await extractPdfText(outputs[1].bytes);
    expect(t0.pageCount).toBe(2);
    expect(t1.pageCount).toBe(3);
    expect(t1.pages[2]).toContain("SOURCE PAGE 5");
  });
});

describe("watermark & page numbers", () => {
  it("adds a diagonal watermark to every page and respects page selection", async () => {
    const src = await makeSamplePdf(3);
    const settings: WatermarkSettings = {
      text: "CONFIDENTIAL", fontSize: 36, color: "#DC2626", opacity: 0.25, rotation: -35, x: 0.5, y: 0.5,
      tile: false, bold: true, pages: "all",
    };
    const out = await addWatermark(src, settings, { interFonts });
    const text = await extractPdfText(out);
    expect(text.pages[0]).toContain("CONFIDENTIAL");
    expect(text.pages[1]).toContain("CONFIDENTIAL");
    expect(text.pages[2]).toContain("CONFIDENTIAL");

    const out2 = await addWatermark(src, { ...settings, pages: [2] }, { interFonts });
    const text2 = await extractPdfText(out2);
    expect(text2.pages[0]).not.toContain("CONFIDENTIAL");
    expect(text2.pages[1]).toContain("CONFIDENTIAL");
  });

  it("adds tiled watermarks", async () => {
    const src = await makeSamplePdf(1);
    const out = await addWatermark(
      src,
      { text: "DRAFT", fontSize: 20, color: "#94A3B8", opacity: 0.3, rotation: -30, x: 0.5, y: 0.5, tile: true, bold: false, pages: "all" },
      { interFonts },
    );
    const text = await extractPdfText(out);
    const occurrences = text.pages[0].split("DRAFT").length - 1;
    expect(occurrences).toBeGreaterThan(2);
  });

  it("adds page numbers in the requested format and position", async () => {
    const src = await makeSamplePdf(3);
    const settings: PageNumberSettings = {
      format: "page-n-of-total", position: "bottom-center", fontSize: 11, color: "#0F172A", opacity: 1, margin: 24,
      startNumber: 1, customText: "Page", pages: "all",
    };
    const out = await addPageNumbers(src, settings, { interFonts });
    const text = await extractPdfText(out);
    expect(text.pages[0]).toContain("Page 1 of 3");
    expect(text.pages[1]).toContain("Page 2 of 3");
    expect(text.pages[2]).toContain("Page 3 of 3");

    const out2 = await addPageNumbers(src, { ...settings, format: "n", startNumber: 5, pages: [2, 3] }, { interFonts });
    const text2 = await extractPdfText(out2);
    expect(text2.pages[0]).not.toMatch(/\b5\b/);
    expect(text2.pages[1]).toContain("5");
    expect(text2.pages[2]).toContain("6");
  });
});

describe("images to PDF", () => {
  it("converts PNG and JPEG images into a PDF", async () => {
    const out = await imagesToPdf(
      [
        { name: "a.png", bytes: makePng(400, 200), mime: "image/png", width: 400, height: 200 },
        { name: "b.jpg", bytes: tinyJpegBytes(), mime: "image/jpeg", width: 1, height: 1 },
      ],
      { pageSize: "a4", orientation: "auto", margin: 24, quality: 0.9 },
    );
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getSize()).toMatchObject({ width: 841.89, height: 595.28 });
    expect(doc.getPage(1).getSize()).toMatchObject({ width: 595.28, height: 841.89 });

    const fit = await imagesToPdf(
      [{ name: "a.png", bytes: makePng(400, 200), mime: "image/png", width: 400, height: 200 }],
      { pageSize: "fit", orientation: "auto", margin: 10, quality: 0.9 },
    );
    const fitDoc = await PDFDocument.load(fit);
    expect(fitDoc.getPage(0).getSize()).toMatchObject({ width: 420, height: 220 });
  });
});

describe("security & metadata", () => {
  const settings: EncryptSettings = {
    userPassword: "user-pass",
    ownerPassword: "owner-pass",
    algorithm: "AES-256",
    permissions: { printing: true, copying: false, modifying: false, annotating: false },
  };

  it("protects a PDF with a password and unlocks it with the correct password", async () => {
    const src = await makeSamplePdf(2);
    const protectedBytes = await protectPdf(src, { settings });
    await expect(PDFDocument.load(protectedBytes)).rejects.toThrow();

    await expect(unlockPdf(protectedBytes, "nope")).rejects.toThrow(/incorrect/i);
    await expect(loadPdfLibDocument(protectedBytes, "nope")).rejects.toThrow();

    const noPw = await unlockPdf(protectedBytes, "");
    expect(noPw.status).toBe("password-required");

    const result = await unlockPdf(protectedBytes, "user-pass");
    expect(result.status).toBe("unlocked");
    if (result.status === "unlocked") {
      const reopened = await PDFDocument.load(result.bytes);
      expect(reopened.getPageCount()).toBe(2);
      const text = await extractPdfText(result.bytes);
      expect(text.pages[0]).toContain("SOURCE PAGE 1");
    }

    // Owner password also unlocks.
    const owner = await unlockPdf(protectedBytes, "owner-pass");
    expect(owner.status).toBe("unlocked");
  });

  it("reports non-encrypted PDFs instead of failing", async () => {
    const src = await makeSamplePdf(1);
    const result = await unlockPdf(src, "anything");
    expect(result.status).toBe("not-encrypted");
  });

  it("reads and writes metadata", async () => {
    const src = await makeSamplePdf(1, { label: "Meta" });
    const fields = await readMetadata(src);
    expect(fields.title).toBe("Meta PDF");
    expect(fields.author).toBe("Unit Test");
    expect(fields.keywords).toBe("test, pdf");
    const out = await writeMetadata(src, {
      ...fields,
      title: "Updated Title",
      author: "New Author",
      subject: "New Subject",
      keywords: "alpha, beta",
      creator: "PDFCraft Test",
      creationDate: "2024-05-06T10:20",
      modificationDate: "2025-01-02T03:04",
    });
    const read = await readMetadata(out);
    expect(read.title).toBe("Updated Title");
    expect(read.author).toBe("New Author");
    expect(read.subject).toBe("New Subject");
    expect(read.keywords).toBe("alpha, beta");
    expect(read.creator).toBe("PDFCraft Test");
    expect(read.creationDate).toBe("2024-05-06T10:20");
    expect(read.modificationDate).toBe("2025-01-02T03:04");
  });
});

describe("compress", () => {
  it("light compression rewrites the PDF and reports honest sizes", async () => {
    const src = await makeSamplePdf(3);
    const result = await compressPdf(src, { level: "light", imageQuality: 0.7, maxImageDimension: 1600, removeMetadata: false });
    expect(result.originalSize).toBe(src.byteLength);
    expect(result.newSize).toBeLessThanOrEqual(result.originalSize);
    expect(result.newSize).toBe(result.bytes.byteLength);
    const text = await extractPdfText(result.bytes);
    expect(text.pageCount).toBe(3);
    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getTitle()).toBe("Sample PDF");
  });

  it("strong compression without a canvas environment falls back to structural optimization", async () => {
    const src = await makeSamplePdf(2);
    const result = await compressPdf(src, { level: "strong", imageQuality: 0.6, maxImageDimension: 1200, removeMetadata: true });
    expect(result.newSize).toBeLessThanOrEqual(result.originalSize);
    const text = await extractPdfText(result.bytes);
    expect(text.pageCount).toBe(2);
    const reopened = await PDFDocument.load(result.bytes);
    expect(reopened.getTitle() ?? "").toBe("");
  });

  it("leaves rotated pages intact after compression", async () => {
    const src = await makeSamplePdf(1, { rotations: { 0: 90 } });
    const result = await compressPdf(src, { level: "light", imageQuality: 0.7, maxImageDimension: 1600, removeMetadata: false });
    const doc = await PDFDocument.load(result.bytes);
    expect(doc.getPage(0).getRotation().angle).toBe(90);
  });
});
