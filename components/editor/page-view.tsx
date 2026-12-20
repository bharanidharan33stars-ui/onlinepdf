"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { PDFPageProxy } from "pdfjs-dist";
import { useShallow } from "zustand/react/shallow";
import type {
  Annotation,
  BoxAnnotation,
  EditorPage,
  HighlightAnnotation,
  ImageAnnotation,
  RedactionAnnotation,
  ShapeAnnotation,
  SignatureAnnotation,
  TextAnnotation,
  WhiteoutAnnotation,
} from "@/types/editor";
import { LAZY_RENDER_MARGIN, MAX_FONT_SIZE, MIN_FONT_SIZE, ZOOM_DEBOUNCE_MS } from "@/lib/config";
import { loadEditorPageProxy, useEditorStore } from "@/lib/editor/editor-store";
import { useEditorUiStore } from "@/lib/editor/ui-store";
import {
  clampAnnotationPosition,
  fromAnnotationLocal,
  hitTestTopmost,
  MEASURE_FONT_CSS,
  measureTextBlock,
  resizeTextAnnotation,
  translateAnnotation,
  toAnnotationLocal,
} from "@/lib/editor/editor-utils";
import { lineHeightFor, splitLines } from "@/lib/editor/text-layout";
import { pageDisplaySize, rotateVectorCW, totalPageRotation } from "@/lib/pdf/page-mapping";
import { renderPageToCanvas, type RenderHandle } from "@/lib/pdf/pdf-renderer";
import { clamp, createId, mod } from "@/lib/utils";
import { AnnotationView, SelectionOverlay } from "./annotation-view";
import { PdfTextLayer } from "./text-layer";

type Point = { x: number; y: number };

interface ShapeDrag {
  type: "shape" | "highlight" | "whiteout" | "redaction";
  start: Point;
  current: Point;
}

type Interaction =
  | { type: "move"; id: string; start: Point; orig: Annotation; begun: boolean }
  | { type: "resize"; id: string; handle: string; orig: BoxAnnotation; begun: boolean }
  | { type: "rotate"; id: string; orig: BoxAnnotation; center: Point; startAngle: number; begun: boolean }
  | { type: "shape"; drag: ShapeDrag }
  | { type: "draw"; tool: "pen" | "highlighter"; points: number[] }
  | { type: "erase"; removed: Set<string> };

function ScaledLayer({ zoom, width, height, children, zIndex = 10 }: { zoom: number; width: number; height: number; children: ReactNode; zIndex?: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-0 top-0"
      style={{ width, height, transform: `scale(${zoom})`, transformOrigin: "0 0", zIndex }}
    >
      {children}
    </div>
  );
}

function rectFrom(start: Point, current: Point, constrain: boolean) {
  let end = current;
  if (constrain) {
    const side = Math.max(Math.abs(current.x - start.x), Math.abs(current.y - start.y));
    end = {
      x: start.x + Math.sign(current.x - start.x || 1) * side,
      y: start.y + Math.sign(current.y - start.y || 1) * side,
    };
  }
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    w: Math.max(1, Math.abs(end.x - start.x)),
    h: Math.max(1, Math.abs(end.y - start.y)),
    end,
  };
}

export interface PageViewProps {
  page: EditorPage;
  index: number;
}

/**
 * One page of the editor: lazily rendered PDF canvas, annotation previews, selection
 * frame, text editing and all pointer tools (move/resize/rotate, draw, shapes, highlights,
 * whiteout, redaction, eraser, text drafts).
 */
export function PageView({ page, index }: PageViewProps) {
  const zoom = useEditorStore((s) => s.zoom);
  const activeTool = useEditorStore((s) => s.activeTool);
  const selectedAnnotationId = useEditorStore((s) => s.selectedAnnotationId);
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const toolSettings = useEditorStore((s) => s.toolSettings);
  const selectedPageIds = useEditorStore((s) => s.selectedPageIds);
  const annotations = useEditorStore(useShallow((s) => s.annotations.filter((a) => a.pageId === page.id)));

  const display = pageDisplaySize(page);
  const rotation = totalPageRotation(page);
  const selected = annotations.find((a) => a.id === selectedAnnotationId) ?? null;
  const isSelectedPage = selectedPageIds.includes(page.id);

  const pageRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const interactionRef = useRef<Interaction | null>(null);
  const hasRenderedRef = useRef(false);
  const draftCancelRef = useRef(false);
  const finishingEditRef = useRef(false);

  const [inView, setInView] = useState(false);
  const [proxy, setProxy] = useState<PDFPageProxy | null>(null);
  const [rendered, setRendered] = useState(false);
  const [preview, setPreview] = useState<Annotation | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number; text: string } | null>(null);

  const textMode = activeTool === "highlight" && toolSettings.highlight.mode === "text";
  const editingAnn = editingTextId ? annotations.find((a) => a.id === editingTextId) : null;

  /* ------------------------------ Visibility ------------------------------ */

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setInView(true);
        }
      },
      { rootMargin: LAZY_RENDER_MARGIN },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /* ------------------------------- Page proxy ----------------------------- */

  useEffect(() => {
    setProxy(null);
    hasRenderedRef.current = false;
    setRendered(false);
  }, [page.sourceId, page.sourceIndex]);

  useEffect(() => {
    if (!inView || page.sourceId === "blank") return;
    let cancelled = false;
    void loadEditorPageProxy(page).then((loaded) => {
      if (!cancelled && loaded) setProxy(loaded);
    });
    return () => {
      cancelled = true;
    };
    // Reload only when the underlying source page changes, not on every history update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, page.sourceId, page.sourceIndex]);

  /* -------------------------------- Rendering ----------------------------- */

  useEffect(() => {
    if (!proxy || !inView) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let handle: RenderHandle | null = null;
    let cancelled = false;
    const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);

    const render = () => {
      if (cancelled) return;
      try {
        handle = renderPageToCanvas(proxy, canvas, {
          scale: zoom * dpr,
          rotation,
          background: "#ffffff",
        });
        handle.promise
          .then((ok) => {
            if (!cancelled && ok) {
              hasRenderedRef.current = true;
              setRendered(true);
            }
          })
          .catch(() => undefined);
      } catch {
        // The document may have been destroyed while this page was visible.
      }
    };

    const timer = window.setTimeout(render, hasRenderedRef.current ? ZOOM_DEBOUNCE_MS : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      handle?.cancel();
    };
  }, [proxy, inView, zoom, rotation]);

  /* ------------------------------- Draft focus ---------------------------- */

  const draftOpen = draft !== null;
  useEffect(() => {
    if (draftOpen) draftRef.current?.focus({ preventScroll: true });
  }, [draftOpen]);

  /* ------------------------------- Geometry ------------------------------- */

  const pointFromEvent = (event: { clientX: number; clientY: number }): Point => {
    const rect = pageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: clamp((event.clientX - rect.left) / zoom, 0, display.width),
      y: clamp((event.clientY - rect.top) / zoom, 0, display.height),
    };
  };

  const capture = (event: ReactPointerEvent<HTMLDivElement>) => {
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort (unsupported on some older browsers).
    }
  };

  const release = (event: ReactPointerEvent<HTMLDivElement>) => {
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Already released.
    }
  };

  /* ------------------------------ Interactions ---------------------------- */

  const beginMove = (orig: Annotation, start: Point) => {
    interactionRef.current = { type: "move", id: orig.id, start, orig: JSON.parse(JSON.stringify(orig)) as Annotation, begun: false };
  };

  const beginResize = (handle: string, orig: BoxAnnotation) => {
    interactionRef.current = { type: "resize", id: orig.id, handle, orig: JSON.parse(JSON.stringify(orig)) as BoxAnnotation, begun: false };
  };

  const beginRotate = (orig: BoxAnnotation, start: Point) => {
    const center = { x: orig.x + orig.w / 2, y: orig.y + orig.h / 2 };
    const startAngle = (Math.atan2(start.y - center.y, start.x - center.x) * 180) / Math.PI;
    interactionRef.current = { type: "rotate", id: orig.id, orig: JSON.parse(JSON.stringify(orig)) as BoxAnnotation, center, startAngle, begun: false };
  };

  const buildShapePreview = (start: Point, current: Point, constrain: boolean): ShapeAnnotation => {
    const { x, y, w, h, end } = rectFrom(start, current, constrain);
    const settings = useEditorStore.getState().toolSettings.shape;
    return {
      id: "preview",
      pageId: page.id,
      kind: "shape",
      shape: settings.kind,
      x,
      y,
      w,
      h,
      rotation: 0,
      opacity: settings.opacity,
      stroke: settings.stroke,
      strokeWidth: settings.strokeWidth,
      fill: settings.fill,
      lineDir: (end.x - start.x) * (end.y - start.y) >= 0 ? "main" : "anti",
    };
  };

  const buildRectPreview = (drag: ShapeDrag, constrain: boolean): Annotation | null => {
    const { x, y, w, h } = rectFrom(drag.start, drag.current, constrain);
    const settings = useEditorStore.getState().toolSettings;
    if (drag.type === "highlight") {
      const ann: HighlightAnnotation = {
        id: "preview",
        pageId: page.id,
        kind: "highlight",
        source: "rect",
        x,
        y,
        w,
        h,
        rotation: 0,
        opacity: settings.highlight.opacity,
        color: settings.highlight.color,
      };
      return ann;
    }
    if (drag.type === "whiteout") {
      const ann: WhiteoutAnnotation = {
        id: "preview",
        pageId: page.id,
        kind: "whiteout",
        x,
        y,
        w,
        h,
        rotation: 0,
        opacity: 1,
        color: settings.whiteout.color,
      };
      return ann;
    }
    const ann: RedactionAnnotation = {
      id: "preview",
      pageId: page.id,
      kind: "redaction",
      x,
      y,
      w,
      h,
      rotation: 0,
      opacity: 1,
      color: settings.redaction.color,
    };
    return ann;
  };

  const buildDrawPreview = (tool: "pen" | "highlighter", points: number[]): Annotation => {
    const settings = useEditorStore.getState().toolSettings.draw;
    return {
      id: "preview",
      pageId: page.id,
      kind: "draw",
      tool,
      points: points.slice(),
      stroke: tool === "pen" ? settings.penColor : settings.highlighterColor,
      strokeWidth: tool === "pen" ? settings.penWidth : settings.highlighterWidth,
      opacity: tool === "pen" ? settings.penOpacity : settings.highlighterOpacity,
    };
  };

  const eraseAt = (point: Point, interaction: Extract<Interaction, { type: "erase" }>) => {
    const state = useEditorStore.getState();
    const hit = hitTestTopmost(state.annotations, page.id, point.x, point.y, 4 / state.zoom);
    if (!hit || interaction.removed.has(hit.id)) return;
    interaction.removed.add(hit.id);
    state.removeAnnotationLive(hit.id);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("textarea, input, [contenteditable='true']")) return;
    if (textMode) return; // let the text layer handle selection

    const state = useEditorStore.getState();
    const ui = useEditorUiStore.getState();
    const point = pointFromEvent(event);
    const tool = state.activeTool;

    if (tool === "select") {
      const handle = target.closest<HTMLElement>("[data-handle]")?.dataset.handle;
      const current = state.annotations.find((a) => a.id === state.selectedAnnotationId);
      if (handle && current && current.kind !== "draw") {
        event.preventDefault();
        capture(event);
        if (handle === "rotate") beginRotate(current, point);
        else beginResize(handle, current);
        return;
      }
      const hit = hitTestTopmost(state.annotations, page.id, point.x, point.y, 4 / state.zoom);
      if (hit) {
        if (hit.id !== state.selectedAnnotationId) state.selectAnnotation(hit.id);
        event.preventDefault();
        capture(event);
        beginMove(hit, point);
      } else {
        state.selectAnnotation(null);
      }
      return;
    }

    if (tool === "text") {
      const hit = hitTestTopmost(state.annotations, page.id, point.x, point.y, 2 / state.zoom);
      if (hit && hit.kind === "text") {
        state.startEditingText(hit.id);
        return;
      }
      event.preventDefault();
      setDraft({ x: point.x, y: point.y, text: "" });
      return;
    }

    if (tool === "image") {
      const pending = ui.pendingImage;
      if (!pending) {
        ui.showToast("Choose an image first, then click the page.", "info");
        return;
      }
      event.preventDefault();
      const width = Math.min(display.width * 0.7, 320);
      const height = Math.max(8, (width * pending.naturalHeight) / Math.max(1, pending.naturalWidth));
      const ann: ImageAnnotation = {
        id: createId("image"),
        pageId: page.id,
        kind: "image",
        x: clamp(point.x, 0, display.width - width),
        y: clamp(point.y, 0, display.height - height),
        w: width,
        h: height,
        rotation: 0,
        opacity: 1,
        src: pending.src,
        naturalWidth: pending.naturalWidth,
        naturalHeight: pending.naturalHeight,
        name: pending.name,
      };
      state.addAnnotation(ann, "Add image");
      ui.setPendingImage(null);
      state.setActiveTool("select");
      return;
    }

    if (tool === "signature") {
      const pending = ui.pendingSignature;
      if (!pending) {
        ui.openSignatureDialog();
        return;
      }
      event.preventDefault();
      const width = Math.min(display.width * 0.5, 240);
      const height = Math.max(8, (width * pending.naturalHeight) / Math.max(1, pending.naturalWidth));
      const ann: SignatureAnnotation = {
        id: createId("signature"),
        pageId: page.id,
        kind: "signature",
        x: clamp(point.x, 0, display.width - width),
        y: clamp(point.y, 0, display.height - height),
        w: width,
        h: height,
        rotation: 0,
        opacity: 1,
        src: pending.src,
        naturalWidth: pending.naturalWidth,
        naturalHeight: pending.naturalHeight,
        name: pending.name,
      };
      state.addAnnotation(ann, "Add signature");
      ui.setPendingSignature(null);
      state.setActiveTool("select");
      return;
    }

    if (tool === "pen" || tool === "highlighter") {
      event.preventDefault();
      capture(event);
      const points = [point.x, point.y];
      interactionRef.current = { type: "draw", tool, points };
      setPreview(buildDrawPreview(tool, points));
      return;
    }

    if (tool === "shape" || tool === "highlight" || tool === "whiteout" || tool === "redaction") {
      event.preventDefault();
      capture(event);
      const dragType = tool === "shape" ? "shape" : tool;
      interactionRef.current = { type: "shape", drag: { type: dragType, start: point, current: point } };
      setPreview(tool === "shape" ? buildShapePreview(point, point, false) : buildRectPreview({ type: dragType, start: point, current: point }, false));
      return;
    }

    if (tool === "eraser") {
      event.preventDefault();
      capture(event);
      state.beginTransaction("Erase objects");
      const interaction: Extract<Interaction, { type: "erase" }> = { type: "erase", removed: new Set() };
      interactionRef.current = interaction;
      eraseAt(point, interaction);
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const interaction = interactionRef.current;
    if (!interaction) return;
    const point = pointFromEvent(event);
    const state = useEditorStore.getState();

    if (interaction.type === "move") {
      const dx = point.x - interaction.start.x;
      const dy = point.y - interaction.start.y;
      if (!interaction.begun) {
        if (Math.hypot(dx, dy) < 1.5) return;
        state.beginTransaction("Move object");
        interaction.begun = true;
      }
      const next = clampAnnotationPosition(translateAnnotation(interaction.orig, dx, dy), display.width, display.height);
      state.updateAnnotation(interaction.id, () => next, { live: true });
      return;
    }

    if (interaction.type === "resize") {
      if (!interaction.begun) {
        state.beginTransaction("Resize object");
        interaction.begun = true;
      }
      const local = toAnnotationLocal(interaction.orig, point.x, point.y);
      const next = computeResize(interaction.orig, interaction.handle, local);
      state.updateAnnotation(interaction.id, () => next, { live: true });
      return;
    }

    if (interaction.type === "rotate") {
      if (!interaction.begun) {
        state.beginTransaction("Rotate object");
        interaction.begun = true;
      }
      const angle = (Math.atan2(point.y - interaction.center.y, point.x - interaction.center.x) * 180) / Math.PI;
      let next = mod(interaction.orig.rotation + (angle - interaction.startAngle), 360);
      if (event.shiftKey) next = Math.round(next / 15) * 15;
      state.updateAnnotation(interaction.id, (ann) => (ann.kind === "draw" ? ann : { ...ann, rotation: next }), { live: true });
      return;
    }

    if (interaction.type === "shape") {
      interaction.drag.current = point;
      const drag = interaction.drag;
      if (drag.type === "shape") setPreview(buildShapePreview(drag.start, point, event.shiftKey));
      else setPreview(buildRectPreview(drag, event.shiftKey));
      return;
    }

    if (interaction.type === "draw") {
      const points = interaction.points;
      const lastX = points[points.length - 2];
      const lastY = points[points.length - 1];
      if (Math.hypot(point.x - lastX, point.y - lastY) < 0.8) return;
      points.push(point.x, point.y);
      setPreview(buildDrawPreview(interaction.tool, points));
      return;
    }

    if (interaction.type === "erase") {
      eraseAt(point, interaction);
    }
  };

  const finishInteraction = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const interaction = interactionRef.current;
    interactionRef.current = null;
    release(event);
    const state = useEditorStore.getState();

    if (interaction) {
      if (interaction.type === "move" || interaction.type === "resize" || interaction.type === "rotate") {
        if (interaction.begun) {
          if (cancelled) state.cancelTransaction();
          else state.commitTransaction();
        }
      } else if (interaction.type === "erase") {
        if (cancelled) state.cancelTransaction();
        else state.commitTransaction();
      } else if (interaction.type === "shape" && preview) {
        if (!cancelled && preview.kind !== "draw" && preview.w * preview.h >= 4) {
          const committed = { ...preview, id: createId(preview.kind) } as Annotation;
          state.addAnnotation(committed);
        }
      } else if (interaction.type === "draw" && preview && preview.kind === "draw") {
        if (!cancelled && preview.points.length >= 4) {
          state.addAnnotation({ ...preview, id: createId("draw") });
        }
      }
    }
    setPreview(null);
  };

  /* ---------------------------- Text selection ---------------------------- */

  const createHighlightsFromSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const textLayer = pageRef.current?.querySelector(".editor-text-layer");
    const pageEl = pageRef.current;
    if (!textLayer || !pageEl || !textLayer.contains(range.commonAncestorContainer)) return;
    const pageRect = pageEl.getBoundingClientRect();
    const settings = useEditorStore.getState().toolSettings.highlight;
    const groupId = createId("hlgroup");
    const anns: HighlightAnnotation[] = [];
    for (const rect of Array.from(range.getClientRects())) {
      if (rect.width < 1 || rect.height < 1) continue;
      const x = clamp((rect.left - pageRect.left) / zoom, 0, display.width);
      const y = clamp((rect.top - pageRect.top) / zoom, 0, display.height);
      const right = clamp((rect.right - pageRect.left) / zoom, 0, display.width);
      const bottom = clamp((rect.bottom - pageRect.top) / zoom, 0, display.height);
      const w = right - x;
      const h = bottom - y;
      if (w < 1 || h < 1) continue;
      anns.push({
        id: createId("highlight"),
        pageId: page.id,
        kind: "highlight",
        source: "text",
        groupId,
        x,
        y,
        w,
        h,
        rotation: 0,
        color: settings.color,
        opacity: settings.opacity,
      });
    }
    if (anns.length === 0) return;
    useEditorStore.getState().addAnnotations(anns, { label: anns.length > 1 ? "Highlight text" : "Add highlight" });
    sel.removeAllRanges();
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (interactionRef.current) {
      finishInteraction(event, false);
      return;
    }
    if (textMode) {
      window.setTimeout(createHighlightsFromSelection, 0);
    }
  };

  const onPointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (interactionRef.current) finishInteraction(event, true);
  };

  /* ------------------------------- Text drafts ---------------------------- */

  const commitDraft = () => {
    if (!draft) return;
    const text = draft.text;
    const position = { x: draft.x, y: draft.y };
    setDraft(null);
    if (!text.trim()) return;
    const settings = useEditorStore.getState().toolSettings.text;
    const metrics = measureTextBlock(text, settings);
    const ann: TextAnnotation = {
      id: createId("text"),
      pageId: page.id,
      kind: "text",
      x: position.x,
      y: position.y,
      w: metrics.width,
      h: metrics.height,
      rotation: 0,
      opacity: settings.opacity,
      text,
      fontFamily: settings.fontFamily,
      fontSize: settings.fontSize,
      bold: settings.bold,
      italic: settings.italic,
      underline: settings.underline,
      color: settings.color,
      align: settings.align,
    };
    const state = useEditorStore.getState();
    state.addAnnotation(ann, "Add text");
    state.setActiveTool("select");
  };

  const onDraftKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      draftCancelRef.current = true;
      setDraft(null);
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      commitDraft();
    }
  };

  const onEditChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    if (!editingAnn || editingAnn.kind !== "text") return;
    const text = event.target.value;
    useEditorStore.getState().updateAnnotation(
      editingAnn.id,
      (ann) => (ann.kind === "text" ? resizeTextAnnotation({ ...ann, text }) : ann),
      { live: true },
    );
  };

  const finishEditing = (commit: boolean) => {
    finishingEditRef.current = true;
    const state = useEditorStore.getState();
    if (commit) {
      const current = state.annotations.find((a) => a.id === state.editingTextId);
      if (current && current.kind === "text" && current.text.trim() === "") {
        state.removeAnnotationLive(current.id);
      }
    }
    state.stopEditingText(commit);
  };

  const onEditKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      finishEditing(false);
    } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.currentTarget.blur();
    }
  };

  /* --------------------------------- Render -------------------------------- */

  const cursor = textMode
    ? "text"
    : activeTool === "select"
      ? "default"
      : activeTool === "text"
        ? "text"
        : activeTool === "eraser"
          ? "cell"
          : "crosshair";
  const drawingTool = activeTool !== "select" && !textMode;

  const draftMetrics = draft ? measureTextBlock(draft.text || "Type", toolSettings.text) : null;
  const draftWidth = draft ? clamp((draftMetrics?.width ?? 120) + 14, 140, Math.max(140, display.width - draft.x)) : 0;
  const draftHeight = draft ? Math.max(44, splitLines(draft.text).length * lineHeightFor(toolSettings.text.fontSize) + 18) : 0;

  return (
    <div ref={wrapperRef} className="flex flex-col items-center" data-page-wrapper={page.id}>
      <div className="relative">
        <span className="pointer-events-none absolute -top-5 left-0 text-[11px] font-medium tabular-nums text-slate-500" aria-hidden>
          {index + 1}
        </span>
        <div
          ref={pageRef}
          id={`page-${page.id}`}
          data-page-id={page.id}
          data-testid="pdf-page"
          role="group"
          aria-label={`Page ${index + 1}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onDoubleClick={(event) => {
            const state = useEditorStore.getState();
            if (state.activeTool !== "select") return;
            const point = pointFromEvent(event);
            const hit = hitTestTopmost(state.annotations, page.id, point.x, point.y, 4 / state.zoom);
            if (hit && hit.kind === "text") state.startEditingText(hit.id);
          }}
          className={`relative overflow-visible bg-white page-shadow select-none ${isSelectedPage ? "ring-1 ring-primary/40" : ""}`}
          style={{
            width: display.width * zoom,
            height: display.height * zoom,
            cursor,
            touchAction: drawingTool ? "none" : "pan-x pan-y",
          }}
        >
          {!rendered && page.sourceId !== "blank" ? <div className="page-skeleton absolute inset-0" aria-hidden /> : null}
          <canvas ref={canvasRef} data-rendered={rendered ? "true" : "false"} className="absolute inset-0 block h-full w-full" aria-hidden />
          {page.sourceId === "blank" ? <div className="absolute inset-0 bg-white" aria-hidden /> : null}

          <ScaledLayer zoom={zoom} width={display.width} height={display.height} zIndex={10}>
            {annotations.map((ann) => (ann.id === editingTextId ? null : <AnnotationView key={ann.id} ann={ann} />))}
          </ScaledLayer>

          {preview ? (
            <ScaledLayer zoom={zoom} width={display.width} height={display.height} zIndex={11}>
              <AnnotationView ann={preview} />
            </ScaledLayer>
          ) : null}

          {textMode && proxy ? <PdfTextLayer page={proxy} rotation={rotation} zoom={zoom} active /> : null}

          {selected && !editingAnn ? <SelectionOverlay ann={selected} zoom={zoom} /> : null}

          {draft ? (
            <textarea
              ref={draftRef}
              value={draft.text}
              aria-label="New text"
              placeholder="Type text…"
              onChange={(event) => setDraft((d) => (d ? { ...d, text: event.target.value } : d))}
              onKeyDown={onDraftKeyDown}
              onBlur={() => {
                if (draftCancelRef.current) {
                  draftCancelRef.current = false;
                  return;
                }
                commitDraft();
              }}
              className="absolute z-50 resize-none overflow-hidden rounded-sm border border-primary bg-white/95 p-1 text-ink shadow-sm outline-none ring-2 ring-primary/20"
              style={{
                left: draft.x * zoom,
                top: draft.y * zoom,
                width: draftWidth * zoom,
                height: draftHeight * zoom,
                fontFamily: MEASURE_FONT_CSS[toolSettings.text.fontFamily],
                fontSize: toolSettings.text.fontSize * zoom,
                lineHeight: `${lineHeightFor(toolSettings.text.fontSize) * zoom}px`,
                fontWeight: toolSettings.text.bold ? 700 : 400,
                fontStyle: toolSettings.text.italic ? "italic" : "normal",
                textDecoration: toolSettings.text.underline ? "underline" : "none",
                textAlign: toolSettings.text.align,
                color: toolSettings.text.color,
              }}
            />
          ) : null}

          {editingAnn && editingAnn.kind === "text" ? (
            <textarea
              value={editingAnn.text}
              aria-label="Edit text"
              autoFocus
              onChange={onEditChange}
              onKeyDown={onEditKeyDown}
              onBlur={() => {
                if (finishingEditRef.current) {
                  finishingEditRef.current = false;
                  return;
                }
                finishEditing(true);
              }}
              className="absolute z-50 resize-none overflow-hidden rounded-sm border border-primary bg-white/95 p-1 shadow-sm outline-none ring-2 ring-primary/20"
              style={{
                left: editingAnn.x * zoom,
                top: editingAnn.y * zoom,
                width: Math.max(80, editingAnn.w * zoom + 24),
                height: Math.max(38, editingAnn.h * zoom + 10),
                transform: editingAnn.rotation ? `rotate(${editingAnn.rotation}deg)` : undefined,
                transformOrigin: "center",
                fontFamily: MEASURE_FONT_CSS[editingAnn.fontFamily],
                fontSize: editingAnn.fontSize * zoom,
                lineHeight: `${lineHeightFor(editingAnn.fontSize) * zoom}px`,
                fontWeight: editingAnn.bold ? 700 : 400,
                fontStyle: editingAnn.italic ? "italic" : "normal",
                textDecoration: editingAnn.underline ? "underline" : "none",
                textAlign: editingAnn.align,
                color: editingAnn.color,
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Resizes a box annotation by dragging one of its 8 handles. Works in the
 * annotation's local (rotated) frame and keeps the opposite corner anchored.
 */
function computeResize(orig: BoxAnnotation, handle: string, local: Point): BoxAnnotation {
  const hx = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
  const hy = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;
  const anchorX = (-hx * orig.w) / 2;
  const anchorY = (-hy * orig.h) / 2;
  const MIN = 8;

  let newW = hx !== 0 ? Math.max(MIN, Math.abs(local.x - anchorX)) : orig.w;
  let newH = hy !== 0 ? Math.max(MIN, Math.abs(local.y - anchorY)) : orig.h;

  const anchorPage = fromAnnotationLocal(orig, anchorX, anchorY);

  if (orig.kind === "text") {
    const ratio = Math.max(newW / orig.w, newH / orig.h);
    const fontSize = clamp(orig.fontSize * ratio, MIN_FONT_SIZE, MAX_FONT_SIZE);
    const textAnn = resizeTextAnnotation({ ...orig, fontSize });
    const newAnchorLocal = { x: (-hx * textAnn.w) / 2, y: (-hy * textAnn.h) / 2 };
    const rel = rotateVectorCW(newAnchorLocal.x, newAnchorLocal.y, orig.rotation);
    const cx = anchorPage.x - rel.x;
    const cy = anchorPage.y - rel.y;
    return { ...textAnn, x: cx - textAnn.w / 2, y: cy - textAnn.h / 2 };
  }

  if ((orig.kind === "image" || orig.kind === "signature") && hx !== 0 && hy !== 0) {
    const scale = Math.max(newW / orig.w, newH / orig.h);
    newW = orig.w * scale;
    newH = orig.h * scale;
  }

  const newAnchorLocal = { x: (-hx * newW) / 2, y: (-hy * newH) / 2 };
  const rel = rotateVectorCW(newAnchorLocal.x, newAnchorLocal.y, orig.rotation);
  const cx = anchorPage.x - rel.x;
  const cy = anchorPage.y - rel.y;
  return { ...orig, w: newW, h: newH, x: cx - newW / 2, y: cy - newH / 2 };
}
