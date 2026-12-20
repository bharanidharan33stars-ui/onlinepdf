import { beforeEach, describe, expect, it } from "vitest";
import type { EditorPage, HighlightAnnotation, TextAnnotation } from "@/types/editor";
import { computeDropIndex, EDITOR_INITIAL_STATE, useEditorStore } from "@/lib/editor/editor-store";

function makePage(id: string, overrides: Partial<EditorPage> = {}): EditorPage {
  return {
    id,
    sourceId: "main",
    sourceIndex: 0,
    rotation: 0,
    width: 600,
    height: 800,
    baseRotation: 0,
    cropBox: [0, 0, 600, 800],
    ...overrides,
  };
}

function makeText(id: string, pageId: string, overrides: Partial<TextAnnotation> = {}): TextAnnotation {
  return {
    id,
    pageId,
    kind: "text",
    x: 10,
    y: 20,
    w: 100,
    h: 20,
    rotation: 0,
    opacity: 1,
    text: "Hello",
    fontFamily: "inter",
    fontSize: 14,
    bold: false,
    italic: false,
    underline: false,
    color: "#0F172A",
    align: "left",
    ...overrides,
  };
}

function makeHighlight(id: string, pageId: string, groupId: string): HighlightAnnotation {
  return {
    id,
    pageId,
    kind: "highlight",
    source: "text",
    groupId,
    x: 0,
    y: 0,
    w: 50,
    h: 12,
    rotation: 0,
    opacity: 0.4,
    color: "#FDE047",
  };
}

function firstText(): TextAnnotation {
  const ann = useEditorStore.getState().annotations[0];
  if (ann.kind !== "text") throw new Error("expected a text annotation");
  return ann;
}

function reset() {
  useEditorStore.setState({
    ...EDITOR_INITIAL_STATE,
    status: "ready",
    pages: [makePage("p1"), makePage("p2"), makePage("p3")],
    annotations: [],
    selectedPageId: "p1",
    selectedPageIds: ["p1"],
    past: [],
    future: [],
    transaction: null,
    isDirty: false,
    lastActionLabel: null,
    lastActionAt: 0,
    zoom: 1,
    fitMode: "custom",
  });
}

describe("editor store", () => {
  beforeEach(reset);

  it("adds annotations as history entries and selects them", () => {
    const store = useEditorStore.getState();
    store.addAnnotation(makeText("a1", "p1"));
    const state = useEditorStore.getState();
    expect(state.annotations).toHaveLength(1);
    expect(state.past).toHaveLength(1);
    expect(state.past[0].label).toBe("Add text");
    expect(state.selectedAnnotationId).toBe("a1");
    expect(state.selectedPageId).toBe("p1");
    expect(state.isDirty).toBe(true);
  });

  it("undoes and redoes document changes", () => {
    const store = useEditorStore.getState();
    store.addAnnotation(makeText("a1", "p1"));
    store.undo();
    expect(useEditorStore.getState().annotations).toHaveLength(0);
    expect(useEditorStore.getState().future).toHaveLength(1);
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().annotations).toHaveLength(1);
    expect(useEditorStore.getState().past).toHaveLength(1);
  });

  it("coalesces rapid style edits into one history entry", () => {
    const store = useEditorStore.getState();
    store.addAnnotation(makeText("a1", "p1"));
    useEditorStore.getState().updateAnnotation("a1", (ann) => ({ ...ann, opacity: 0.8 }), { label: "Edit text style", coalesce: true });
    useEditorStore.getState().updateAnnotation("a1", (ann) => ({ ...ann, opacity: 0.6 }), { label: "Edit text style", coalesce: true });
    const state = useEditorStore.getState();
    expect(state.past).toHaveLength(2);
    expect(firstText().opacity).toBe(0.6);
  });

  it("groups live updates in a transaction and commits one snapshot", () => {
    const store = useEditorStore.getState();
    store.addAnnotation(makeText("a1", "p1"));
    useEditorStore.getState().beginTransaction("Move object");
    useEditorStore.getState().updateAnnotation("a1", (ann) => ({ ...ann, x: 50 }));
    useEditorStore.getState().updateAnnotation("a1", (ann) => ({ ...ann, x: 80 }));
    expect(useEditorStore.getState().past).toHaveLength(1);
    useEditorStore.getState().commitTransaction();
    expect(useEditorStore.getState().past).toHaveLength(2);
    expect(firstText().x).toBe(80);
    useEditorStore.getState().undo();
    expect(firstText().x).toBe(10);
  });

  it("cancels a transaction and restores the previous document", () => {
    useEditorStore.getState().addAnnotation(makeText("a1", "p1"));
    useEditorStore.getState().beginTransaction("Resize object");
    useEditorStore.getState().updateAnnotation("a1", (ann) => ({ ...ann, w: 300 }));
    useEditorStore.getState().cancelTransaction();
    expect(firstText().w).toBe(100);
    expect(useEditorStore.getState().transaction).toBeNull();
  });

  it("removes every highlight rectangle of a text selection group", () => {
    useEditorStore.getState().addAnnotations([makeHighlight("h1", "p1", "g1"), makeHighlight("h2", "p1", "g1"), makeHighlight("h3", "p1", "g2")]);
    useEditorStore.getState().removeAnnotation("h1");
    expect(useEditorStore.getState().annotations.map((a) => a.id)).toEqual(["h3"]);
  });

  it("deletes pages with their annotations but keeps at least one page", () => {
    useEditorStore.getState().addAnnotation(makeText("a1", "p1"));
    expect(useEditorStore.getState().deletePages(["p1"])).toBe(true);
    expect(useEditorStore.getState().pages.map((p) => p.id)).toEqual(["p2", "p3"]);
    expect(useEditorStore.getState().annotations).toHaveLength(0);
    expect(useEditorStore.getState().selectedPageId).toBe("p2");
    expect(useEditorStore.getState().deletePages(["p2", "p3"])).toBe(false);
    expect(useEditorStore.getState().pages).toHaveLength(2);
  });

  it("rotates pages and their annotations together", () => {
    useEditorStore.getState().addAnnotation(makeText("a1", "p1"));
    useEditorStore.getState().rotatePages(["p1"], 90);
    const state = useEditorStore.getState();
    expect(state.pages[0].rotation).toBe(90);
    const ann = firstText();
    expect(ann.rotation).toBe(90);
    expect(Math.round(ann.x)).toBe(720);
    expect(Math.round(ann.y)).toBe(50);
  });

  it("duplicates a page together with its annotations", () => {
    useEditorStore.getState().addAnnotation(makeText("a1", "p1"));
    useEditorStore.getState().duplicatePages(["p1"]);
    const state = useEditorStore.getState();
    expect(state.pages).toHaveLength(4);
    expect(state.pages[1].id).not.toBe("p1");
    expect(state.annotations).toHaveLength(2);
    expect(state.annotations[1].pageId).toBe(state.pages[1].id);
    expect(state.annotations[1].id).not.toBe("a1");
  });

  it("reorders and reverses pages", () => {
    useEditorStore.getState().movePage(0, 2);
    expect(useEditorStore.getState().pages.map((p) => p.id)).toEqual(["p2", "p3", "p1"]);
    useEditorStore.getState().reversePages();
    expect(useEditorStore.getState().pages.map((p) => p.id)).toEqual(["p1", "p3", "p2"]);
  });

  it("supports additive page selection", () => {
    useEditorStore.getState().selectPage("p2", true);
    expect(useEditorStore.getState().selectedPageIds).toEqual(["p1", "p2"]);
    useEditorStore.getState().selectPage("p1", true);
    expect(useEditorStore.getState().selectedPageIds).toEqual(["p2"]);
    expect(useEditorStore.getState().selectedPageId).toBe("p2");
  });

  it("clears the annotation selection when switching tools", () => {
    useEditorStore.getState().addAnnotation(makeText("a1", "p1"));
    expect(useEditorStore.getState().selectedAnnotationId).toBe("a1");
    useEditorStore.getState().setActiveTool("text");
    expect(useEditorStore.getState().selectedAnnotationId).toBeNull();
    expect(useEditorStore.getState().activeTool).toBe("text");
  });

  it("clamps zoom values", () => {
    useEditorStore.getState().setZoom(99);
    expect(useEditorStore.getState().zoom).toBe(4);
    useEditorStore.getState().setZoom(0.01);
    expect(useEditorStore.getState().zoom).toBe(0.25);
    useEditorStore.getState().setZoom(1);
    useEditorStore.getState().zoomIn();
    expect(useEditorStore.getState().zoom).toBeCloseTo(1.1);
  });

  it("sanitizes the document name", () => {
    useEditorStore.getState().setFileName("  my file.pdf ");
    expect(useEditorStore.getState().fileName).toBe("my file.pdf");
    useEditorStore.getState().setFileName("   ");
    expect(useEditorStore.getState().fileName).toBe("document.pdf");
  });
});

describe("computeDropIndex", () => {
  const pages = ["A", "B", "C", "D"].map((id) => makePage(id));

  it("computes the destination index for drops", () => {
    expect(computeDropIndex(pages, "A", "C", false)).toBe(1);
    expect(computeDropIndex(pages, "A", "C", true)).toBe(2);
    expect(computeDropIndex(pages, "D", "A", false)).toBe(0);
    expect(computeDropIndex(pages, "B", "D", true)).toBe(3);
  });
});
