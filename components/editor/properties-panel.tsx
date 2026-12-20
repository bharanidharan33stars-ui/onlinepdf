"use client";

import type { ReactNode } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Copy,
  Eraser,
  Highlighter,
  Image as ImageIcon,
  Italic,
  MousePointer2,
  PaintBucket,
  PenLine,
  ShieldAlert,
  Signature,
  TextSelect,
  Trash2,
  Type,
  Underline,
  X,
} from "lucide-react";
import type { Annotation, AnnotationBase, FontFamilyKey, ShapeKind, TextAlign, TextAnnotation } from "@/types/editor";
import { FONT_FAMILIES, HIGHLIGHT_SWATCHES, MAX_FONT_SIZE, MIN_FONT_SIZE } from "@/lib/config";
import { useEditorStore } from "@/lib/editor/editor-store";
import { useEditorUiStore } from "@/lib/editor/ui-store";
import { annotationKindLabel, resizeTextAnnotation } from "@/lib/editor/editor-utils";
import { pageDisplaySize } from "@/lib/pdf/page-mapping";
import { clamp, cn, formatBytes, mod } from "@/lib/utils";
import { ColorField, Segmented } from "@/components/ui/segmented";
import { inputClass } from "@/components/ui/form";
import { Alert, Badge } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";

/* ------------------------------- primitives ------------------------------- */

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="border-b border-line px-3.5 py-3 last:border-b-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">{title}</h3>
        {action}
      </div>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

function NumField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10.5px] font-medium text-muted">{label}</span>
      <div className="relative">
        <input
          type="number"
          value={Number.isFinite(value) ? Math.round(value * 10) / 10 : 0}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onChange={(event) => {
            const next = parseFloat(event.target.value);
            if (Number.isFinite(next)) onChange(clamp(next, min ?? -Infinity, max ?? Infinity));
          }}
          className={cn(inputClass, "h-8 pr-6 text-xs tabular-nums")}
        />
        {suffix ? <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted">{suffix}</span> : null}
      </div>
    </label>
  );
}

function RangeField({
  label,
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.05,
  format = (v: number) => `${Math.round(v * 100)}%`,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
}) {
  return (
    <label className="block">
      <span className="mb-0.5 flex items-center justify-between text-[10.5px] font-medium text-muted">
        <span>{label}</span>
        <span className="tabular-nums text-slate-500">{format(value)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(parseFloat(event.target.value))} className="editor-range" />
    </label>
  );
}

function StyleToggle({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex size-8 items-center justify-center rounded-lg border text-sm transition-colors",
        active ? "border-primary bg-primary-soft text-primary" : "border-line bg-white text-slate-600 hover:border-slate-300 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------ style editors ----------------------------- */

function TextStyleControls({
  value,
  onChange,
}: {
  value: Pick<TextAnnotation, "fontFamily" | "fontSize" | "bold" | "italic" | "underline" | "align" | "color" | "opacity">;
  onChange: (patch: Partial<TextAnnotation>) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <label className="block min-w-0">
          <span className="mb-1 block text-[10.5px] font-medium text-muted">Font</span>
          <select value={value.fontFamily} onChange={(event) => onChange({ fontFamily: event.target.value as FontFamilyKey })} className={cn(inputClass, "h-8 px-2 text-xs")}>
            {FONT_FAMILIES.map((font) => (
              <option key={font.key} value={font.key}>
                {font.label}
              </option>
            ))}
          </select>
        </label>
        <NumField label="Size" value={value.fontSize} min={MIN_FONT_SIZE} max={MAX_FONT_SIZE} onChange={(fontSize) => onChange({ fontSize })} suffix="pt" />
      </div>
      <div className="flex items-center gap-1">
        <StyleToggle label="Bold" active={value.bold} onClick={() => onChange({ bold: !value.bold })}>
          <Bold aria-hidden className="size-3.5" />
        </StyleToggle>
        <StyleToggle label="Italic" active={value.italic} onClick={() => onChange({ italic: !value.italic })}>
          <Italic aria-hidden className="size-3.5" />
        </StyleToggle>
        <StyleToggle label="Underline" active={value.underline} onClick={() => onChange({ underline: !value.underline })}>
          <Underline aria-hidden className="size-3.5" />
        </StyleToggle>
        <span className="mx-1 h-5 w-px bg-line" />
        <Segmented<TextAlign>
          size="sm"
          fullWidth={false}
          ariaLabel="Text alignment"
          value={value.align}
          onChange={(align) => onChange({ align })}
          options={[
            { value: "left", label: <AlignLeft aria-label="Align left" className="size-3.5" /> },
            { value: "center", label: <AlignCenter aria-label="Align center" className="size-3.5" /> },
            { value: "right", label: <AlignRight aria-label="Align right" className="size-3.5" /> },
          ]}
        />
      </div>
      <ColorField label="Text color" value={value.color} onChange={(color) => onChange({ color })} />
      <RangeField label="Opacity" value={value.opacity} onChange={(opacity) => onChange({ opacity })} />
    </>
  );
}

const SHAPE_OPTIONS: { value: ShapeKind; label: string }[] = [
  { value: "rect", label: "Rect" },
  { value: "ellipse", label: "Ellipse" },
  { value: "triangle", label: "Triangle" },
  { value: "line", label: "Line" },
  { value: "arrow", label: "Arrow" },
];

/* -------------------------------- main panel ------------------------------ */

export interface PropertiesPanelProps {
  className?: string;
  onRequestClose?: () => void;
}

/** Right panel: properties of the selected object, settings of the active tool, or document info. */
export function PropertiesPanel({ className, onRequestClose }: PropertiesPanelProps) {
  const selected = useEditorStore((s) => (s.selectedAnnotationId ? (s.annotations.find((a) => a.id === s.selectedAnnotationId) ?? null) : null));
  const selectedPage = useEditorStore((s) => s.pages.find((p) => p.id === s.selectedPageId) ?? null);
  const activeTool = useEditorStore((s) => s.activeTool);
  const toolSettings = useEditorStore((s) => s.toolSettings);
  const updateToolSettings = useEditorStore((s) => s.updateToolSettings);
  const updateAnnotation = useEditorStore((s) => s.updateAnnotation);
  const duplicateAnnotation = useEditorStore((s) => s.duplicateAnnotation);
  const removeAnnotation = useEditorStore((s) => s.removeAnnotation);
  const selectAnnotation = useEditorStore((s) => s.selectAnnotation);
  const openSignatureDialog = useEditorUiStore((s) => s.openSignatureDialog);
  const pendingImage = useEditorUiStore((s) => s.pendingImage);
  const pendingSignature = useEditorUiStore((s) => s.pendingSignature);
  const pages = useEditorStore((s) => s.pages);
  const fileName = useEditorStore((s) => s.fileName);
  const fileSize = useEditorStore((s) => s.fileSize);
  const zoom = useEditorStore((s) => s.zoom);
  const sources = useEditorStore((s) => s.sources);
  const annotations = useEditorStore((s) => s.annotations);
  const editingTextId = useEditorStore((s) => s.editingTextId);

  const patch = (updater: (ann: Annotation) => Annotation, label?: string) => {
    if (!selected) return;
    updateAnnotation(selected.id, updater, { label, coalesce: true });
  };

  const patchBase = (partial: Partial<AnnotationBase>) => {
    patch((ann) => ({ ...ann, ...partial }) as Annotation);
  };

  const patchText = (partial: Partial<TextAnnotation>, label = "Edit text style") => {
    patch((ann) => (ann.kind === "text" ? resizeTextAnnotation({ ...ann, ...partial }) : ann), label);
  };

  const heading = selected
    ? annotationKindLabel(selected.kind)
    : activeTool === "select"
      ? "Document"
      : `${activeTool === "pen" || activeTool === "highlighter" ? "Freehand" : activeTool === "whiteout" ? "Whiteout" : activeTool === "redaction" ? "Redaction" : activeTool.charAt(0).toUpperCase() + activeTool.slice(1)} tool`;

  const HeadingIcon = selected ? null : activeTool === "select" ? MousePointer2 : activeTool === "text" ? Type : activeTool === "image" ? ImageIcon : activeTool === "signature" ? Signature : activeTool === "shape" ? ShapesIcon : activeTool === "highlight" ? TextSelect : activeTool === "whiteout" ? PaintBucket : activeTool === "redaction" ? ShieldAlert : activeTool === "eraser" ? Eraser : activeTool === "highlighter" ? Highlighter : PenLine;

  return (
    <aside className={cn("flex h-full min-h-0 flex-col bg-white", className)} aria-label="Properties panel">
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-line px-3">
        <h2 className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-ink">
          {HeadingIcon ? <HeadingIcon aria-hidden className="size-3.5 shrink-0 text-muted" /> : null}
          <span className="truncate">{heading}</span>
        </h2>
        <div className="flex items-center gap-0.5">
          {selected ? (
            <button type="button" onClick={() => selectAnnotation(null)} aria-label="Deselect object" className="rounded-md p-1 text-muted hover:bg-slate-100 hover:text-ink">
              <X aria-hidden className="size-3.5" />
            </button>
          ) : null}
          {onRequestClose ? (
            <button type="button" onClick={onRequestClose} aria-label="Close properties panel" className="rounded-md p-1 text-muted hover:bg-slate-100 hover:text-ink xl:hidden">
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="editor-scroll min-h-0 flex-1 overflow-y-auto">
        {selected ? (
          <>
            <Section
              title="Object"
              action={
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => duplicateAnnotation(selected.id)} aria-label="Duplicate object" title="Duplicate" className="rounded-md p-1 text-muted hover:bg-slate-100 hover:text-ink">
                    <Copy aria-hidden className="size-3.5" />
                  </button>
                  <button type="button" onClick={() => removeAnnotation(selected.id)} aria-label="Delete object" title="Delete" className="rounded-md p-1 text-muted hover:bg-red-50 hover:text-danger">
                    <Trash2 aria-hidden className="size-3.5" />
                  </button>
                </div>
              }
            >
              <div className="grid grid-cols-2 gap-2">
                <NumField label="X" value={selected.kind === "draw" ? 0 : selected.x} onChange={(x) => patchBase({ x })} suffix="pt" disabled={selected.kind === "draw"} />
                <NumField label="Y" value={selected.kind === "draw" ? 0 : selected.y} onChange={(y) => patchBase({ y })} suffix="pt" disabled={selected.kind === "draw"} />
              </div>
              {selected.kind !== "draw" ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <NumField label="Width" value={selected.w} min={2} onChange={(w) => patch((ann) => (ann.kind === "draw" ? ann : { ...ann, w }))} suffix="pt" />
                    <NumField label="Height" value={selected.h} min={2} onChange={(h) => patch((ann) => (ann.kind === "draw" ? ann : { ...ann, h }))} suffix="pt" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <NumField label="Rotation" value={mod(selected.rotation, 360)} min={-360} max={360} onChange={(rotation) => patchBase({ rotation })} suffix="°" />
                    <NumField label="Opacity" value={selected.opacity} min={0} max={1} step={0.05} onChange={(opacity) => patchBase({ opacity })} />
                  </div>
                </>
              ) : (
                <RangeField label="Opacity" value={selected.opacity} onChange={(opacity) => patchBase({ opacity })} />
              )}
            </Section>

            {selected.kind === "text" ? (
              <Section title="Text">
                <label className="block">
                  <span className="mb-1 block text-[10.5px] font-medium text-muted">Content</span>
                  <textarea
                    value={selected.text}
                    onChange={(event) => patchText({ text: event.target.value }, "Edit text")}
                    rows={3}
                    className={cn(inputClass, "h-auto min-h-16 py-1.5 text-xs leading-relaxed")}
                  />
                </label>
                {editingTextId === selected.id ? <p className="text-[10.5px] text-primary">Editing on the page…</p> : null}
                <TextStyleControls value={selected} onChange={(part) => patchText(part)} />
              </Section>
            ) : null}

            {selected.kind === "image" || selected.kind === "signature" ? (
              <Section title="Image">
                <div className="checkerboard flex items-center justify-center rounded-lg border border-line p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
                  <img src={selected.src} alt="" className="max-h-20 w-auto max-w-full object-contain" />
                </div>
                <RangeField label="Opacity" value={selected.opacity} onChange={(opacity) => patchBase({ opacity })} />
                <p className="text-[10.5px] leading-relaxed text-muted">Drag the corner handles to resize. Hold the corners to keep the aspect ratio.</p>
              </Section>
            ) : null}

            {selected.kind === "shape" ? (
              <Section title="Shape">
                <Segmented<ShapeKind>
                  ariaLabel="Shape type"
                  size="sm"
                  value={selected.shape}
                  onChange={(shape) => patch((ann) => (ann.kind === "shape" ? { ...ann, shape } : ann), "Change shape")}
                  options={SHAPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                />
                <ColorField label="Stroke color" value={selected.stroke} onChange={(stroke) => patch((ann) => (ann.kind === "shape" ? { ...ann, stroke } : ann))} />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-medium text-muted">Fill</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selected.fill !== null}
                    onClick={() => patch((ann) => (ann.kind === "shape" ? { ...ann, fill: ann.fill ? null : "#2563EB" } : ann), "Toggle fill")}
                    className={cn("relative inline-flex h-5 w-9 items-center rounded-full transition-colors", selected.fill ? "bg-primary" : "bg-slate-300")}
                    aria-label="Fill shape"
                  >
                    <span className={cn("inline-block size-4 rounded-full bg-white shadow transition-transform", selected.fill ? "translate-x-[18px]" : "translate-x-0.5")} />
                  </button>
                </div>
                {selected.fill ? <ColorField label="Fill color" value={selected.fill} onChange={(fill) => patch((ann) => (ann.kind === "shape" ? { ...ann, fill } : ann))} /> : null}
                <RangeField label="Stroke width" value={selected.strokeWidth} min={0} max={24} step={0.5} format={(v) => `${v} pt`} onChange={(strokeWidth) => patch((ann) => (ann.kind === "shape" ? { ...ann, strokeWidth } : ann))} />
              </Section>
            ) : null}

            {selected.kind === "draw" ? (
              <Section title="Stroke">
                <ColorField label="Color" value={selected.stroke} onChange={(stroke) => patch((ann) => (ann.kind === "draw" ? { ...ann, stroke } : ann))} />
                <RangeField label="Width" value={selected.strokeWidth} min={1} max={48} step={1} format={(v) => `${v} pt`} onChange={(strokeWidth) => patch((ann) => (ann.kind === "draw" ? { ...ann, strokeWidth } : ann))} />
                <RangeField label="Opacity" value={selected.opacity} onChange={(opacity) => patchBase({ opacity })} />
              </Section>
            ) : null}

            {selected.kind === "highlight" ? (
              <Section title="Highlight">
                <ColorField label="Color" swatches={HIGHLIGHT_SWATCHES} value={selected.color} onChange={(color) => patch((ann) => (ann.kind === "highlight" ? { ...ann, color } : ann))} />
                <RangeField label="Opacity" value={selected.opacity} onChange={(opacity) => patchBase({ opacity })} />
                <p className="text-[10.5px] text-muted">{selected.source === "text" ? "Created from a text selection." : "Manual rectangular highlight."}</p>
              </Section>
            ) : null}

            {selected.kind === "whiteout" ? (
              <Section title="Whiteout">
                <ColorField label="Cover color" value={selected.color} onChange={(color) => patch((ann) => (ann.kind === "whiteout" ? { ...ann, color } : ann))} />
                <Alert tone="warning">Only a visual cover. The content underneath is still in the PDF.</Alert>
              </Section>
            ) : null}

            {selected.kind === "redaction" ? (
              <Section title="Secure redaction">
                <ColorField label="Redaction color" value={selected.color} onChange={(color) => patch((ann) => (ann.kind === "redaction" ? { ...ann, color } : ann))} />
                <Alert tone="warning">On export, pages with redactions are flattened to an image so the covered content is permanently removed.</Alert>
              </Section>
            ) : null}
          </>
        ) : activeTool !== "select" ? (
          <>
            {activeTool === "text" ? (
              <Section title="Text tool">
                <TextStyleControls value={toolSettings.text} onChange={(part) => updateToolSettings("text", part)} />
                <p className="text-[10.5px] leading-relaxed text-muted">Click anywhere on a page to start typing. Click existing text to edit it.</p>
              </Section>
            ) : null}

            {activeTool === "shape" ? (
              <Section title="Shape tool">
                <Segmented<ShapeKind>
                  ariaLabel="Shape type"
                  size="sm"
                  value={toolSettings.shape.kind}
                  onChange={(kind) => updateToolSettings("shape", { kind })}
                  options={SHAPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                />
                <ColorField label="Stroke color" value={toolSettings.shape.stroke} onChange={(stroke) => updateToolSettings("shape", { stroke })} />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-medium text-muted">Fill</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={toolSettings.shape.fill !== null}
                    onClick={() => updateToolSettings("shape", { fill: toolSettings.shape.fill ? null : "#2563EB" })}
                    className={cn("relative inline-flex h-5 w-9 items-center rounded-full transition-colors", toolSettings.shape.fill ? "bg-primary" : "bg-slate-300")}
                    aria-label="Fill new shapes"
                  >
                    <span className={cn("inline-block size-4 rounded-full bg-white shadow transition-transform", toolSettings.shape.fill ? "translate-x-[18px]" : "translate-x-0.5")} />
                  </button>
                </div>
                {toolSettings.shape.fill ? <ColorField label="Fill color" value={toolSettings.shape.fill} onChange={(fill) => updateToolSettings("shape", { fill })} /> : null}
                <RangeField label="Stroke width" value={toolSettings.shape.strokeWidth} min={0} max={24} step={0.5} format={(v) => `${v} pt`} onChange={(strokeWidth) => updateToolSettings("shape", { strokeWidth })} />
                <RangeField label="Opacity" value={toolSettings.shape.opacity} onChange={(opacity) => updateToolSettings("shape", { opacity })} />
                <p className="text-[10.5px] leading-relaxed text-muted">Drag on a page to draw. Hold Shift for a square/circle.</p>
              </Section>
            ) : null}

            {activeTool === "pen" || activeTool === "highlighter" ? (
              <Section title={activeTool === "pen" ? "Pen tool" : "Highlighter tool"}>
                {activeTool === "pen" ? (
                  <>
                    <ColorField label="Pen color" value={toolSettings.draw.penColor} onChange={(penColor) => updateToolSettings("draw", { penColor })} />
                    <RangeField label="Width" value={toolSettings.draw.penWidth} min={1} max={32} step={1} format={(v) => `${v} pt`} onChange={(penWidth) => updateToolSettings("draw", { penWidth })} />
                    <RangeField label="Opacity" value={toolSettings.draw.penOpacity} onChange={(penOpacity) => updateToolSettings("draw", { penOpacity })} />
                  </>
                ) : (
                  <>
                    <ColorField label="Marker color" swatches={HIGHLIGHT_SWATCHES} value={toolSettings.draw.highlighterColor} onChange={(highlighterColor) => updateToolSettings("draw", { highlighterColor })} />
                    <RangeField label="Width" value={toolSettings.draw.highlighterWidth} min={4} max={48} step={1} format={(v) => `${v} pt`} onChange={(highlighterWidth) => updateToolSettings("draw", { highlighterWidth })} />
                    <RangeField label="Opacity" value={toolSettings.draw.highlighterOpacity} onChange={(highlighterOpacity) => updateToolSettings("draw", { highlighterOpacity })} />
                  </>
                )}
              </Section>
            ) : null}

            {activeTool === "highlight" ? (
              <Section title="Highlight tool">
                <Segmented<"text" | "rect">
                  ariaLabel="Highlight mode"
                  size="sm"
                  value={toolSettings.highlight.mode}
                  onChange={(mode) => updateToolSettings("highlight", { mode })}
                  options={[
                    { value: "text", label: "Text selection" },
                    { value: "rect", label: "Rectangle" },
                  ]}
                />
                <p className="text-[10.5px] leading-relaxed text-muted">
                  {toolSettings.highlight.mode === "text"
                    ? "Select text on a page with your mouse, then release to highlight it."
                    : "Drag a rectangle over the area you want to highlight."}
                </p>
                <ColorField label="Highlight color" swatches={HIGHLIGHT_SWATCHES} value={toolSettings.highlight.color} onChange={(color) => updateToolSettings("highlight", { color })} />
                <RangeField label="Opacity" value={toolSettings.highlight.opacity} onChange={(opacity) => updateToolSettings("highlight", { opacity })} />
              </Section>
            ) : null}

            {activeTool === "whiteout" ? (
              <Section title="Whiteout tool">
                <ColorField label="Cover color" value={toolSettings.whiteout.color} onChange={(color) => updateToolSettings("whiteout", { color })} />
                <Alert tone="warning" title="Visual cover only">
                  Whiteout hides content from view but does not delete it from the PDF. Use the redaction tool for sensitive information.
                </Alert>
                <p className="text-[10.5px] text-muted">Drag a rectangle to cover an area.</p>
              </Section>
            ) : null}

            {activeTool === "redaction" ? (
              <Section title="Redaction tool">
                <ColorField label="Redaction color" value={toolSettings.redaction.color} onChange={(color) => updateToolSettings("redaction", { color })} />
                <Alert tone="warning" title="Permanent on export">
                  Pages containing redactions are flattened to an image when you export, which removes the covered text and images for good.
                </Alert>
                <p className="text-[10.5px] text-muted">Drag a rectangle over content you want to remove.</p>
              </Section>
            ) : null}

            {activeTool === "eraser" ? (
              <Section title="Eraser">
                <p className="text-xs leading-relaxed text-muted">Click or drag over objects you added (text, shapes, drawings, highlights, images) to remove them. Page content from the original PDF is never erased.</p>
              </Section>
            ) : null}

            {activeTool === "image" ? (
              <Section title="Image tool">
                {pendingImage ? (
                  <>
                    <div className="checkerboard flex items-center justify-center rounded-lg border border-line p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
                      <img src={pendingImage.src} alt="" className="max-h-24 w-auto max-w-full object-contain" />
                    </div>
                    <p className="text-xs text-muted">Click on a page to place this image.</p>
                  </>
                ) : (
                  <p className="text-xs leading-relaxed text-muted">Pick the Image tool in the toolbar to choose a PNG or JPEG file, then click a page to place it.</p>
                )}
              </Section>
            ) : null}

            {activeTool === "signature" ? (
              <Section title="Signature tool">
                {pendingSignature ? (
                  <>
                    <div className="checkerboard flex items-center justify-center rounded-lg border border-line p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
                      <img src={pendingSignature.src} alt="" className="max-h-24 w-auto max-w-full object-contain" />
                    </div>
                    <p className="text-xs text-muted">Click on a page to place your signature.</p>
                  </>
                ) : (
                  <Button variant="secondary" size="sm" onClick={openSignatureDialog} leftIcon={<Signature aria-hidden className="size-3.5" />}>
                    Draw or upload a signature
                  </Button>
                )}
              </Section>
            ) : null}
          </>
        ) : (
          <>
            <Section title="Document">
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">File</dt>
                  <dd className="min-w-0 truncate font-medium text-ink" title={fileName}>
                    {fileName}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Size</dt>
                  <dd className="font-medium tabular-nums text-ink">{formatBytes(fileSize)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Pages</dt>
                  <dd className="font-medium tabular-nums text-ink">{pages.length}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">PDF sources</dt>
                  <dd className="font-medium tabular-nums text-ink">{Object.keys(sources).length}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Objects added</dt>
                  <dd className="font-medium tabular-nums text-ink">{annotations.length}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Zoom</dt>
                  <dd className="font-medium tabular-nums text-ink">{Math.round(zoom * 100)}%</dd>
                </div>
                {selectedPage ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted">Selected page</dt>
                    <dd className="font-medium tabular-nums text-ink">
                      {Math.round(pageDisplaySize(selectedPage).width)} × {Math.round(pageDisplaySize(selectedPage).height)} pt
                    </dd>
                  </div>
                ) : null}
              </dl>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="green">{pages.length} page{pages.length === 1 ? "" : "s"}</Badge>
                {annotations.length > 0 ? <Badge tone="blue">{annotations.length} object{annotations.length === 1 ? "" : "s"}</Badge> : <Badge>No edits yet</Badge>}
              </div>
            </Section>

            <Section title="What you can do">
              <ul className="space-y-1.5 text-[11.5px] leading-relaxed text-muted">
                <li>Add text, images, signatures, shapes and freehand drawings.</li>
                <li>Highlight, cover or permanently redact content.</li>
                <li>Reorder, rotate, duplicate, delete, extract or insert pages.</li>
                <li>Export all pages or only the ones you selected.</li>
              </ul>
            </Section>

            <Section title="Limitations">
              <Alert tone="info" title="Existing PDF text can’t be edited like a word processor">
                This editor adds new content on top of your PDF and manages its pages. It does not reflow or rewrite text that is already in the document.
              </Alert>
            </Section>

            <Section title="Privacy">
              <Alert tone="privacy" title="Your files never leave this device">
                All processing happens locally in your browser. There are no uploads, accounts or servers.
              </Alert>
            </Section>
          </>
        )}
      </div>
    </aside>
  );
}

/** Tiny local icon wrapper so the heading can render a shape glyph. */
function ShapesIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <rect x="3" y="3" width="8" height="8" rx="1" />
      <circle cx="17" cy="7" r="4" />
      <path d="M7 21 3 14h8z" />
    </svg>
  );
}
