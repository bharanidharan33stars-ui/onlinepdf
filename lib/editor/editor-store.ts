"use client";

import { create } from "zustand";
import type {
  ActiveTool,
  Annotation,
  AnnotationKind,
  DocumentSnapshot,
  EditorPage,
  HistoryEntry,
  PdfSourceInfo,
  RotationQuarter,
  ToolSettings,
} from "@/types/editor";
import type { PdfErrorCode, PdfErrorInfo } from "@/types/pdf";
import {
  A4_PAGE,
  DEFAULT_FONT_SIZE,
  DEFAULT_TEXT_COLOR,
  HISTORY_LIMIT,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_STEP,
} from "@/lib/config";
import { clamp, createId, mod, normalizeRotation } from "@/lib/utils";
import { normalizeQuarter, pageDisplaySize } from "@/lib/pdf/page-mapping";
import { describePdfError } from "@/lib/pdf/errors";
import { editorPagesFromInfos, openPdfWithPassword, validatePdfFile } from "@/lib/pdf/pdf-loader";
import { cloneAnnotation, rotateAnnotationsOnPage } from "./editor-utils";
import {
  clearSources,
  loadSourcePage,
  registerSource,
  unregisterSource,
} from "./source-registry";

export interface SourceRecord extends PdfSourceInfo {
  bytes: Uint8Array;
  password?: string;
}

export interface TransactionState {
  label: string;
  before: DocumentSnapshot;
}

export interface EditorState {
  status: "empty" | "loading" | "ready" | "error";
  loadingStage: string | null;
  /** Fatal load error for the main document (shown on the empty/error screen). */
  error: { code: PdfErrorCode; message: string } | null;
  fileName: string;
  fileSize: number;
  mainSourceId: string | null;
  sources: Record<string, SourceRecord>;
  pages: EditorPage[];
  annotations: Annotation[];
  past: HistoryEntry[];
  future: HistoryEntry[];
  selectedPageId: string | null;
  selectedPageIds: string[];
  selectedAnnotationId: string | null;
  activeTool: ActiveTool;
  toolSettings: ToolSettings;
  zoom: number;
  fitMode: "custom" | "fit-width" | "fit-page";
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  editingTextId: string | null;
  transaction: TransactionState | null;
  isDirty: boolean;
  lastActionLabel: string | null;
  lastActionAt: number;
}

export interface EditorActions {
  openMainFile: (file: File, password?: string) => Promise<PdfErrorInfo | null>;
  insertPdfFile: (file: File, password?: string) => Promise<PdfErrorInfo | null>;
  resetDocument: () => void;

  undo: () => void;
  redo: () => void;
  beginTransaction: (label: string) => void;
  commitTransaction: () => void;
  cancelTransaction: () => void;

  addAnnotation: (ann: Annotation, label?: string) => void;
  /** Appends an annotation without touching history. Use inside a transaction (drawing, shapes). */
  addAnnotationLive: (ann: Annotation) => void;
  /** Appends several annotations as a single history entry (e.g. multi-line text highlights). */
  addAnnotations: (anns: Annotation[], options?: { label?: string; select?: boolean }) => void;
  updateAnnotation: (
    id: string,
    updater: (ann: Annotation) => Annotation,
    options?: { label?: string; live?: boolean; coalesce?: boolean },
  ) => void;
  /** Updates an annotation and every highlight sharing its group id, as one history entry. */
  updateAnnotationGroup: (
    id: string,
    updater: (ann: Annotation) => Annotation,
    options?: { label?: string; coalesce?: boolean },
  ) => void;
  removeAnnotation: (id: string) => void;
  removeAnnotationLive: (id: string) => void;
  duplicateAnnotation: (id: string) => void;

  selectPage: (id: string, additive?: boolean) => void;
  selectAnnotation: (id: string | null) => void;
  addBlankPage: () => void;
  deletePages: (ids: string[]) => boolean;
  duplicatePages: (ids: string[]) => void;
  rotatePages: (ids: string[], delta: 90 | -90) => void;
  movePage: (fromIndex: number, toIndex: number) => void;
  reversePages: () => void;

  setFileName: (name: string) => void;
  setActiveTool: (tool: ActiveTool) => void;
  updateToolSettings: <K extends keyof ToolSettings>(section: K, patch: Partial<ToolSettings[K]>) => void;
  setZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  applyFitZoom: (zoom: number, mode: "fit-width" | "fit-page") => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  setLeftPanel: (open: boolean) => void;
  setRightPanel: (open: boolean) => void;
  startEditingText: (id: string) => void;
  stopEditingText: (commit: boolean) => void;
  markSaved: () => void;
}

export type EditorStore = EditorState & EditorActions;

export const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  text: {
    fontFamily: "inter",
    fontSize: DEFAULT_FONT_SIZE,
    bold: false,
    italic: false,
    underline: false,
    color: DEFAULT_TEXT_COLOR,
    align: "left",
    opacity: 1,
  },
  shape: { kind: "rect", stroke: "#2563EB", strokeWidth: 2, fill: null, opacity: 1 },
  draw: {
    penColor: "#DC2626",
    penWidth: 3,
    penOpacity: 1,
    highlighterColor: "#FDE047",
    highlighterWidth: 14,
    highlighterOpacity: 0.4,
  },
  highlight: { color: "#FDE047", opacity: 0.45, mode: "text" },
  whiteout: { color: "#FFFFFF" },
  redaction: { color: "#000000" },
};

const INITIAL_STATE: EditorState = {
  status: "empty",
  loadingStage: null,
  error: null,
  fileName: "",
  fileSize: 0,
  mainSourceId: null,
  sources: {},
  pages: [],
  annotations: [],
  past: [],
  future: [],
  selectedPageId: null,
  selectedPageIds: [],
  selectedAnnotationId: null,
  activeTool: "select",
  toolSettings: DEFAULT_TOOL_SETTINGS,
  zoom: 1,
  fitMode: "fit-width",
  leftPanelOpen: true,
  rightPanelOpen: true,
  editingTextId: null,
  transaction: null,
  isDirty: false,
  lastActionLabel: null,
  lastActionAt: 0,
};

function snapshotOf(state: Pick<EditorState, "pages" | "annotations">): DocumentSnapshot {
  return {
    pages: state.pages.map((page) => ({ ...page })),
    annotations: state.annotations.map((ann) => cloneAnnotation(ann)),
  };
}

function snapshotsEqual(a: DocumentSnapshot, b: DocumentSnapshot): boolean {
  if (a.pages.length !== b.pages.length || a.annotations.length !== b.annotations.length) return false;
  for (let i = 0; i < a.pages.length; i += 1) {
    const pa = a.pages[i];
    const pb = b.pages[i];
    if (
      pa.id !== pb.id ||
      pa.rotation !== pb.rotation ||
      pa.sourceId !== pb.sourceId ||
      pa.sourceIndex !== pb.sourceIndex
    ) {
      return false;
    }
  }
  for (let i = 0; i < a.annotations.length; i += 1) {
    if (JSON.stringify(a.annotations[i]) !== JSON.stringify(b.annotations[i])) return false;
  }
  return true;
}

function pushEntry(state: EditorState, label: string): HistoryEntry[] {
  const next = [...state.past, { label, snapshot: snapshotOf(state) }];
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}

/** Ensures the page selection and selected annotation still reference existing objects. */
function validSelection(
  pages: EditorPage[],
  annotations: Annotation[],
  selectedPageId: string | null,
  selectedPageIds: string[],
  selectedAnnotationId: string | null,
): Pick<EditorState, "selectedPageId" | "selectedPageIds" | "selectedAnnotationId"> {
  const pageIds = new Set(pages.map((p) => p.id));
  let ids = selectedPageIds.filter((id) => pageIds.has(id));
  let primary = selectedPageId && pageIds.has(selectedPageId) ? selectedPageId : null;
  if (!primary) {
    primary = ids[0] ?? pages[0]?.id ?? null;
  }
  if (ids.length === 0 && primary) ids = [primary];
  if (primary && !ids.includes(primary)) ids = [primary, ...ids];
  let annId = selectedAnnotationId;
  const ann = annId ? annotations.find((a) => a.id === annId) : undefined;
  if (!ann) annId = null;
  else if (!ids.includes(ann.pageId)) {
    // The selected annotation's page must be part of the selection.
    primary = ann.pageId;
    ids = [ann.pageId];
  }
  return { selectedPageId: primary, selectedPageIds: ids, selectedAnnotationId: annId };
}

function applyRotation(pages: EditorPage[], annotations: Annotation[], ids: Set<string>, delta: 90 | -90) {
  const quarter: RotationQuarter = normalizeRotation(delta);
  let nextAnnotations = annotations;
  const nextPages = pages.map((page) => {
    if (!ids.has(page.id)) return page;
    const before = pageDisplaySize(page);
    nextAnnotations = rotateAnnotationsOnPage(nextAnnotations, page.id, quarter, before.width, before.height);
    return { ...page, rotation: normalizeQuarter(page.rotation + quarter) };
  });
  return { pages: nextPages, annotations: nextAnnotations };
}

function labelForKind(kind: AnnotationKind): string {
  switch (kind) {
    case "text":
      return "Add text";
    case "image":
      return "Add image";
    case "signature":
      return "Add signature";
    case "shape":
      return "Add shape";
    case "draw":
      return "Draw";
    case "highlight":
      return "Add highlight";
    case "whiteout":
      return "Add whiteout";
    case "redaction":
      return "Add redaction";
    default:
      return "Add object";
  }
}

export const useEditorStore = create<EditorStore>()((set, get) => ({
  ...INITIAL_STATE,

  /* ------------------------------ Document ------------------------------ */

  openMainFile: async (file, password) => {
    const previous = get();
    set({ status: "loading", loadingStage: "Reading file…", error: null });
    try {
      const bytes = await validatePdfFile(file);
      set({ loadingStage: "Opening PDF…" });
      const loaded = await openPdfWithPassword(bytes, password);
      set({ loadingStage: "Preparing pages…" });
      const pages = editorPagesFromInfos(loaded.pages, "main", (index) => createId(`p${index + 1}`));

      // Replace all previously registered sources / proxies.
      clearSources();
      registerSource("main", loaded.doc, loaded.destroy);

      const source: SourceRecord = {
        id: "main",
        name: file.name,
        size: file.size,
        numPages: loaded.numPages,
        bytes,
        password: password || undefined,
      };
      set({
        status: "ready",
        loadingStage: null,
        error: null,
        fileName: file.name,
        fileSize: file.size,
        mainSourceId: "main",
        sources: { main: source },
        pages,
        annotations: [],
        past: [],
        future: [],
        selectedPageId: pages[0]?.id ?? null,
        selectedPageIds: pages[0] ? [pages[0].id] : [],
        selectedAnnotationId: null,
        activeTool: "select",
        zoom: 1,
        fitMode: "fit-width",
        editingTextId: null,
        transaction: null,
        isDirty: false,
        lastActionLabel: null,
        lastActionAt: 0,
        leftPanelOpen: previous.leftPanelOpen,
        rightPanelOpen: previous.rightPanelOpen,
      });
      return null;
    } catch (error) {
      const info = describePdfError(error);
      if (previous.status === "ready" && previous.pages.length > 0) {
        // Keep the already open document; the caller decides how to surface the error.
        set({ status: "ready", loadingStage: null });
      } else {
        set({ status: "error", loadingStage: null, error: { code: info.code, message: info.message } });
      }
      return info;
    }
  },

  insertPdfFile: async (file, password) => {
    const state = get();
    if (state.status !== "ready") return { code: "UNKNOWN", message: "Open a PDF first." };
    try {
      const bytes = await validatePdfFile(file);
      const loaded = await openPdfWithPassword(bytes, password);
      const sourceId = createId("src");
      registerSource(sourceId, loaded.doc, loaded.destroy);
      const newPages = editorPagesFromInfos(loaded.pages, sourceId, (index) => createId(`p${index + 1}`));
      const source: SourceRecord = {
        id: sourceId,
        name: file.name,
        size: file.size,
        numPages: loaded.numPages,
        bytes,
        password: password || undefined,
      };
      const current = get();
      const anchorId = current.selectedPageId;
      const anchorIndex = anchorId ? current.pages.findIndex((p) => p.id === anchorId) : -1;
      const insertAt = anchorIndex >= 0 ? anchorIndex + 1 : current.pages.length;
      const pages = [...current.pages.slice(0, insertAt), ...newPages, ...current.pages.slice(insertAt)];
      const firstNew = newPages[0]?.id ?? null;
      set({
        sources: { ...current.sources, [sourceId]: source },
        pages,
        past: pushEntry(current, "Insert pages from PDF"),
        future: [],
        isDirty: true,
        lastActionLabel: "Insert pages from PDF",
        lastActionAt: Date.now(),
        selectedPageId: firstNew ?? current.selectedPageId,
        selectedPageIds: firstNew ? [firstNew] : current.selectedPageIds,
        selectedAnnotationId: null,
      });
      return null;
    } catch (error) {
      return describePdfError(error);
    }
  },

  resetDocument: () => {
    clearSources();
    set({ ...INITIAL_STATE, toolSettings: get().toolSettings });
  },

  /* ------------------------------- History ------------------------------ */

  undo: () => {
    const state = get();
    if (state.past.length === 0) return;
    if (state.transaction) state.commitTransaction();
    const current = get();
    if (current.past.length === 0) return;
    const entry = current.past[current.past.length - 1];
    const future: HistoryEntry[] = [
      { label: entry.label, snapshot: snapshotOf(current) },
      ...current.future,
    ].slice(0, HISTORY_LIMIT);
    const restored = entry.snapshot;
    set({
      pages: restored.pages.map((p) => ({ ...p })),
      annotations: restored.annotations.map((a) => cloneAnnotation(a)),
      past: current.past.slice(0, -1),
      future,
      editingTextId: null,
      isDirty: true,
      lastActionLabel: null,
      lastActionAt: 0,
      ...validSelection(
        restored.pages,
        restored.annotations,
        current.selectedPageId,
        current.selectedPageIds,
        current.selectedAnnotationId,
      ),
    });
  },

  redo: () => {
    const state = get();
    if (state.future.length === 0) return;
    if (state.transaction) state.commitTransaction();
    const current = get();
    if (current.future.length === 0) return;
    const entry = current.future[0];
    const past = pushEntry(current, entry.label);
    const restored = entry.snapshot;
    set({
      pages: restored.pages.map((p) => ({ ...p })),
      annotations: restored.annotations.map((a) => cloneAnnotation(a)),
      past,
      future: current.future.slice(1),
      editingTextId: null,
      isDirty: true,
      lastActionLabel: null,
      lastActionAt: 0,
      ...validSelection(
        restored.pages,
        restored.annotations,
        current.selectedPageId,
        current.selectedPageIds,
        current.selectedAnnotationId,
      ),
    });
  },

  beginTransaction: (label) => {
    const state = get();
    if (state.transaction) return;
    set({ transaction: { label, before: snapshotOf(state) } });
  },

  commitTransaction: () => {
    const state = get();
    const tx = state.transaction;
    if (!tx) return;
    const current = snapshotOf(state);
    if (snapshotsEqual(tx.before, current)) {
      set({ transaction: null });
      return;
    }
    const past = [...state.past, { label: tx.label, snapshot: tx.before }];
    set({
      transaction: null,
      past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past,
      future: [],
      isDirty: true,
      lastActionLabel: tx.label,
      lastActionAt: Date.now(),
    });
  },

  cancelTransaction: () => {
    const state = get();
    const tx = state.transaction;
    if (!tx) return;
    set({
      transaction: null,
      pages: tx.before.pages.map((p) => ({ ...p })),
      annotations: tx.before.annotations.map((a) => cloneAnnotation(a)),
      ...validSelection(
        tx.before.pages,
        tx.before.annotations,
        state.selectedPageId,
        state.selectedPageIds,
        state.selectedAnnotationId,
      ),
    });
  },

  /* ----------------------------- Annotations ---------------------------- */

  addAnnotation: (ann, label) => {
    const state = get();
    const finalLabel = label ?? labelForKind(ann.kind);
    set({
      annotations: [...state.annotations, cloneAnnotation(ann)],
      past: pushEntry(state, finalLabel),
      future: [],
      selectedAnnotationId: ann.id,
      selectedPageId: ann.pageId,
      selectedPageIds: [ann.pageId],
      isDirty: true,
      lastActionLabel: finalLabel,
      lastActionAt: Date.now(),
    });
  },

  addAnnotationLive: (ann) => {
    const state = get();
    set({
      annotations: [...state.annotations, cloneAnnotation(ann)],
      selectedPageId: ann.pageId,
      selectedPageIds: [ann.pageId],
    });
  },

  addAnnotations: (anns, options) => {
    if (anns.length === 0) return;
    const state = get();
    const label = options?.label ?? (anns.length > 1 ? "Add highlights" : labelForKind(anns[0].kind));
    const select = options?.select !== false;
    const first = anns[0];
    set({
      annotations: [...state.annotations, ...anns.map((a) => cloneAnnotation(a))],
      past: pushEntry(state, label),
      future: [],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: Date.now(),
      ...(select
        ? { selectedAnnotationId: first.id, selectedPageId: first.pageId, selectedPageIds: [first.pageId] }
        : { selectedAnnotationId: null }),
    });
  },

  updateAnnotation: (id, updater, options) => {
    const state = get();
    const index = state.annotations.findIndex((a) => a.id === id);
    if (index < 0) return;
    const previous = state.annotations[index];
    const next = updater(previous);
    if (next === previous) return;
    const annotations = state.annotations.slice();
    annotations[index] = next;
    const live = options?.live || !!state.transaction;
    if (live) {
      set({ annotations });
      return;
    }
    const label = options?.label ?? `Edit ${previous.kind}`;
    const now = Date.now();
    const coalesce =
      options?.coalesce === true &&
      state.lastActionLabel === label &&
      now - state.lastActionAt < 1000 &&
      state.past.length > 0;
    set({
      annotations,
      past: coalesce ? state.past : pushEntry(state, label),
      future: [],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: now,
    });
  },

  updateAnnotationGroup: (id, updater, options) => {
    const state = get();
    const target = state.annotations.find((a) => a.id === id);
    if (!target) return;
    const groupId = target.kind === "highlight" ? target.groupId : undefined;
    let changed = false;
    const annotations = state.annotations.map((ann) => {
      if (ann.id !== id && !(groupId && ann.kind === "highlight" && ann.groupId === groupId)) return ann;
      const next = updater(ann);
      if (next !== ann) changed = true;
      return next;
    });
    if (!changed) return;
    const live = !!state.transaction;
    if (live) {
      set({ annotations });
      return;
    }
    const label = options?.label ?? `Edit ${target.kind === "highlight" ? "highlight" : target.kind}`;
    const now = Date.now();
    const coalesce =
      options?.coalesce === true &&
      state.lastActionLabel === label &&
      now - state.lastActionAt < 1000 &&
      state.past.length > 0;
    set({
      annotations,
      past: coalesce ? state.past : pushEntry(state, label),
      future: [],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: now,
    });
  },

  removeAnnotation: (id) => {
    const state = get();
    const target = state.annotations.find((a) => a.id === id);
    if (!target) return;
    const label = target.kind === "highlight" && target.groupId ? "Delete highlight" : "Delete object";
    const removed = removeIds(state.annotations, [id]);
    set({
      annotations: removed,
      past: pushEntry(state, label),
      future: [],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: Date.now(),
      ...validSelection(state.pages, removed, state.selectedPageId, state.selectedPageIds, state.selectedAnnotationId),
    });
  },

  removeAnnotationLive: (id) => {
    const state = get();
    const removed = removeIds(state.annotations, [id]);
    if (removed === state.annotations) return;
    set({
      annotations: removed,
      ...validSelection(state.pages, removed, state.selectedPageId, state.selectedPageIds, state.selectedAnnotationId),
    });
  },

  duplicateAnnotation: (id) => {
    const state = get();
    const source = state.annotations.find((a) => a.id === id);
    if (!source) return;
    const copy = cloneAnnotation(source);
    copy.id = createId(source.kind);
    if (copy.kind !== "draw") {
      copy.x += 14;
      copy.y += 14;
    } else {
      copy.points = copy.points.map((v, i) => v + (i % 2 === 0 ? 14 : 14));
    }
    const label = "Duplicate object";
    set({
      annotations: [...state.annotations, copy],
      past: pushEntry(state, label),
      future: [],
      selectedAnnotationId: copy.id,
      selectedPageId: copy.pageId,
      selectedPageIds: [copy.pageId],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: Date.now(),
    });
  },

  /* ------------------------------- Pages -------------------------------- */

  selectPage: (id, additive = false) => {
    const state = get();
    if (!state.pages.some((p) => p.id === id)) return;
    let ids: string[];
    let primary = id;
    if (additive) {
      if (state.selectedPageIds.includes(id)) {
        ids = state.selectedPageIds.filter((p) => p !== id);
        if (ids.length === 0) {
          ids = [id];
          primary = id;
        } else if (state.selectedPageId === id) {
          primary = ids[ids.length - 1];
        } else {
          primary = state.selectedPageId ?? ids[0];
        }
      } else {
        ids = [...state.selectedPageIds, id];
      }
    } else {
      ids = [id];
    }
    const selectedAnnotationId = state.selectedAnnotationId;
    const ann = selectedAnnotationId ? state.annotations.find((a) => a.id === selectedAnnotationId) : undefined;
    set({
      selectedPageId: primary,
      selectedPageIds: ids,
      selectedAnnotationId: ann && ids.includes(ann.pageId) ? selectedAnnotationId : null,
      editingTextId: state.editingTextId && ids.includes(id) ? state.editingTextId : null,
    });
  },

  selectAnnotation: (id) => {
    const state = get();
    if (!id) {
      set({ selectedAnnotationId: null });
      return;
    }
    const ann = state.annotations.find((a) => a.id === id);
    if (!ann) return;
    set({
      selectedAnnotationId: id,
      selectedPageId: ann.pageId,
      selectedPageIds: [ann.pageId],
    });
  },

  addBlankPage: () => {
    const state = get();
    const anchor = state.selectedPageId;
    const anchorIndex = anchor ? state.pages.findIndex((p) => p.id === anchor) : -1;
    const insertAt = anchorIndex >= 0 ? anchorIndex + 1 : state.pages.length;
    const page: EditorPage = {
      id: createId("blank"),
      sourceId: "blank",
      sourceIndex: -1,
      rotation: 0,
      width: A4_PAGE.width,
      height: A4_PAGE.height,
      baseRotation: 0,
      cropBox: [0, 0, A4_PAGE.width, A4_PAGE.height],
    };
    const pages = [...state.pages.slice(0, insertAt), page, ...state.pages.slice(insertAt)];
    const label = "Add blank page";
    set({
      pages,
      past: pushEntry(state, label),
      future: [],
      selectedPageId: page.id,
      selectedPageIds: [page.id],
      selectedAnnotationId: null,
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: Date.now(),
    });
  },

  deletePages: (ids) => {
    const state = get();
    const removeIdsSet = new Set(ids);
    const pages = state.pages.filter((p) => !removeIdsSet.has(p.id));
    if (pages.length === 0 || pages.length === state.pages.length) return false;
    const annotations = state.annotations.filter((a) => !removeIdsSet.has(a.pageId));
    const firstKept = state.pages.find((p) => !removeIdsSet.has(p.id));
    const fallback = firstKept ?? pages[0];
    const label = ids.length > 1 ? "Delete pages" : "Delete page";
    set({
      pages,
      annotations,
      past: pushEntry(state, label),
      future: [],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: Date.now(),
      editingTextId: null,
      selectedPageId: fallback.id,
      selectedPageIds: [fallback.id],
      selectedAnnotationId: null,
    });
    return true;
  },

  duplicatePages: (ids) => {
    const state = get();
    const wanted = new Set(ids);
    if (wanted.size === 0) return;
    const pages: EditorPage[] = [];
    const annotations: Annotation[] = [];
    const newSelection: string[] = [];
    for (const page of state.pages) {
      pages.push(page);
      const pageAnns = state.annotations.filter((a) => a.pageId === page.id);
      annotations.push(...pageAnns);
      if (!wanted.has(page.id)) continue;
      const copy: EditorPage = { ...page, id: createId("page") };
      pages.push(copy);
      for (const ann of pageAnns) {
        annotations.push({ ...cloneAnnotation(ann), id: createId(ann.kind), pageId: copy.id });
      }
      newSelection.push(copy.id);
    }
    const label = ids.length > 1 ? "Duplicate pages" : "Duplicate page";
    set({
      pages,
      annotations,
      past: pushEntry(state, label),
      future: [],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: Date.now(),
      selectedPageId: newSelection[0] ?? state.selectedPageId,
      selectedPageIds: newSelection.length > 0 ? newSelection : state.selectedPageIds,
      selectedAnnotationId: null,
    });
  },

  rotatePages: (ids, delta) => {
    const state = get();
    const wanted = new Set(ids);
    if (wanted.size === 0) return;
    const { pages, annotations } = applyRotation(state.pages, state.annotations, wanted, delta);
    const label =
      ids.length > 1
        ? delta > 0
          ? "Rotate pages clockwise"
          : "Rotate pages counter-clockwise"
        : delta > 0
          ? "Rotate page clockwise"
          : "Rotate page counter-clockwise";
    set({
      pages,
      annotations,
      past: pushEntry(state, label),
      future: [],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: Date.now(),
    });
  },

  movePage: (fromIndex, toIndex) => {
    const state = get();
    const count = state.pages.length;
    if (fromIndex === toIndex || fromIndex < 0 || fromIndex >= count) return;
    const target = clamp(toIndex, 0, count - 1);
    if (target === fromIndex) return;
    const pages = state.pages.slice();
    const [moved] = pages.splice(fromIndex, 1);
    pages.splice(target, 0, moved);
    const label = "Reorder pages";
    set({
      pages,
      past: pushEntry(state, label),
      future: [],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: Date.now(),
    });
  },

  reversePages: () => {
    const state = get();
    if (state.pages.length < 2) return;
    const label = "Reverse page order";
    set({
      pages: state.pages.slice().reverse(),
      past: pushEntry(state, label),
      future: [],
      isDirty: true,
      lastActionLabel: label,
      lastActionAt: Date.now(),
    });
  },

  /* ------------------------------- Tools -------------------------------- */

  setFileName: (name) => set({ fileName: name.trim() || "document.pdf" }),

  setActiveTool: (tool) => {
    const state = get();
    if (state.editingTextId) state.stopEditingText(true);
    const after = get();
    set({
      activeTool: tool,
      selectedAnnotationId: tool === "select" ? after.selectedAnnotationId : null,
    });
  },

  updateToolSettings: (section, patch) => {
    const state = get();
    set({ toolSettings: { ...state.toolSettings, [section]: { ...state.toolSettings[section], ...patch } } });
  },

  setZoom: (zoom) => {
    set({ zoom: clamp(Math.round(zoom * 100) / 100, ZOOM_MIN, ZOOM_MAX), fitMode: "custom" });
  },

  zoomIn: () => {
    const state = get();
    set({
      zoom: clamp(Math.round((state.zoom + ZOOM_STEP) * 100) / 100, ZOOM_MIN, ZOOM_MAX),
      fitMode: "custom",
    });
  },

  zoomOut: () => {
    const state = get();
    set({
      zoom: clamp(Math.round((state.zoom - ZOOM_STEP) * 100) / 100, ZOOM_MIN, ZOOM_MAX),
      fitMode: "custom",
    });
  },

  applyFitZoom: (zoom, mode) => {
    set({ zoom: clamp(Math.round(zoom * 100) / 100, ZOOM_MIN, ZOOM_MAX), fitMode: mode });
  },

  toggleLeftPanel: () => set({ leftPanelOpen: !get().leftPanelOpen }),
  toggleRightPanel: () => set({ rightPanelOpen: !get().rightPanelOpen }),
  setLeftPanel: (open) => set({ leftPanelOpen: open }),
  setRightPanel: (open) => set({ rightPanelOpen: open }),

  startEditingText: (id) => {
    const state = get();
    const ann = state.annotations.find((a) => a.id === id);
    if (!ann || ann.kind !== "text") return;
    if (state.transaction) state.commitTransaction();
    get().beginTransaction("Edit text");
    set({
      editingTextId: id,
      activeTool: "select",
      selectedAnnotationId: id,
      selectedPageId: ann.pageId,
      selectedPageIds: [ann.pageId],
    });
  },

  stopEditingText: (commit) => {
    const state = get();
    if (!state.editingTextId) return;
    set({ editingTextId: null });
    if (state.transaction) {
      if (commit) get().commitTransaction();
      else get().cancelTransaction();
    }
  },

  markSaved: () => set({ isDirty: false }),
}));

/** Removes annotations by id; highlight rectangles sharing a group id are removed together. */
function removeIds(annotations: Annotation[], ids: string[]): Annotation[] {
  const drop = new Set<string>(ids);
  for (const id of ids) {
    const ann = annotations.find((a) => a.id === id);
    if (ann && ann.kind === "highlight" && ann.groupId) {
      for (const other of annotations) {
        if (other.kind === "highlight" && other.groupId === ann.groupId) drop.add(other.id);
      }
    }
  }
  if (drop.size === 0) return annotations;
  return annotations.filter((a) => !drop.has(a.id));
}

/* -------------------------------------------------------------------------- */
/*  Selectors & helpers                                                       */
/* -------------------------------------------------------------------------- */

export function selectSelectedAnnotation(state: EditorState): Annotation | null {
  if (!state.selectedAnnotationId) return null;
  return state.annotations.find((a) => a.id === state.selectedAnnotationId) ?? null;
}

export function selectSelectedPage(state: EditorState): EditorPage | null {
  if (!state.selectedPageId) return null;
  return state.pages.find((p) => p.id === state.selectedPageId) ?? null;
}

/** Loads a PDF.js page proxy for an editor page. */
export async function loadEditorPageProxy(page: EditorPage) {
  if (page.sourceId === "blank") return null;
  return loadSourcePage(page.sourceId, page.sourceIndex);
}

/** Removes a source and its record (used when tests/consumers need to drop inserted files). */
export function dropSource(sourceId: string): void {
  unregisterSource(sourceId);
  const state = useEditorStore.getState();
  if (!state.sources[sourceId]) return;
  const sources = { ...state.sources };
  delete sources[sourceId];
  useEditorStore.setState({ sources });
}

/** Exposed for tests: the store's pure initial state. */
export const EDITOR_INITIAL_STATE = INITIAL_STATE;

/** Utility used by the page sidebar to compute the destination index when dropping a page. */
export function computeDropIndex(pages: EditorPage[], draggedId: string, targetId: string, after: boolean): number {
  const from = pages.findIndex((p) => p.id === draggedId);
  const target = pages.findIndex((p) => p.id === targetId);
  if (from < 0 || target < 0) return from;
  let insertAt = after ? target + 1 : target;
  if (from < insertAt) insertAt -= 1;
  return mod(insertAt, pages.length);
}

export { pageDisplaySize };
