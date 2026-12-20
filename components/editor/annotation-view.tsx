"use client";

import type { CSSProperties } from "react";
import type {
  BoxAnnotation,
  DrawAnnotation,
  HighlightAnnotation,
  ImageAnnotation,
  ShapeAnnotation,
  SignatureAnnotation,
  TextAnnotation,
  WhiteoutAnnotation,
  RedactionAnnotation,
} from "@/types/editor";
import { annotationBounds, MEASURE_FONT_CSS } from "@/lib/editor/editor-utils";
import { lineHeightFor } from "@/lib/editor/text-layout";

/* -------------------------------------------------------------------------- */
/*  Static previews (mirror how the exporter draws each object)                */
/* -------------------------------------------------------------------------- */

function boxStyle(ann: BoxAnnotation): CSSProperties {
  return {
    position: "absolute",
    left: ann.x,
    top: ann.y,
    width: Math.max(1, ann.w),
    height: Math.max(1, ann.h),
    transform: ann.rotation ? `rotate(${ann.rotation}deg)` : undefined,
    transformOrigin: "center",
    pointerEvents: "none",
  };
}

function textStyle(ann: TextAnnotation): CSSProperties {
  return {
    ...boxStyle(ann),
    fontFamily: MEASURE_FONT_CSS[ann.fontFamily],
    fontSize: ann.fontSize,
    lineHeight: `${lineHeightFor(ann.fontSize)}px`,
    fontWeight: ann.bold ? 700 : 400,
    fontStyle: ann.italic ? "italic" : "normal",
    textDecoration: ann.underline ? "underline" : "none",
    textUnderlineOffset: "0.12em",
    textAlign: ann.align,
    color: ann.color,
    opacity: ann.opacity,
    whiteSpace: "pre",
    overflow: "visible",
  };
}

function TextPreview({ ann }: { ann: TextAnnotation }) {
  if (!ann.text) return null;
  return <div style={textStyle(ann)}>{ann.text}</div>;
}

function ImagePreview({ ann }: { ann: ImageAnnotation | SignatureAnnotation }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- data URL preview, never optimized
    <img src={ann.src} alt="" draggable={false} style={{ ...boxStyle(ann), objectFit: "fill", opacity: ann.opacity }} />
  );
}

function arrowHeadPoints(w: number, h: number, strokeWidth: number, anti: boolean): { tip: [number, number]; wings: [number, number][] } | null {
  const start = anti ? { x: 0, y: h } : { x: 0, y: 0 };
  const end = anti ? { x: w, y: 0 } : { x: w, y: h };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.5) return null;
  const headLength = Math.min(length * 0.45, Math.max(10, strokeWidth * 4));
  const baseAngle = Math.atan2(dy, dx) + Math.PI;
  const headAngle = (28 * Math.PI) / 180;
  const wings: [number, number][] = [-1, 1].map((sign) => {
    const angle = baseAngle + sign * headAngle;
    return [end.x + Math.cos(angle) * headLength, end.y + Math.sin(angle) * headLength];
  });
  return { tip: [end.x, end.y], wings };
}

function ShapePreview({ ann }: { ann: ShapeAnnotation }) {
  const w = Math.max(1, ann.w);
  const h = Math.max(1, ann.h);
  const strokeWidth = Math.max(0, ann.strokeWidth);
  const stroke = strokeWidth > 0 ? ann.stroke : "none";
  const fill = ann.fill ?? "none";
  const arrow = ann.shape === "arrow" ? arrowHeadPoints(w, h, strokeWidth, ann.lineDir === "anti") : null;

  return (
    <div style={{ ...boxStyle(ann), opacity: ann.opacity }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block", overflow: "visible" }} aria-hidden>
        {ann.shape === "rect" ? (
          <rect
            x={strokeWidth / 2}
            y={strokeWidth / 2}
            width={Math.max(0.5, w - strokeWidth)}
            height={Math.max(0.5, h - strokeWidth)}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
        ) : null}
        {ann.shape === "ellipse" ? (
          <ellipse
            cx={w / 2}
            cy={h / 2}
            rx={Math.max(0.5, (w - strokeWidth) / 2)}
            ry={Math.max(0.5, (h - strokeWidth) / 2)}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
        ) : null}
        {ann.shape === "triangle" ? (
          <polygon
            points={`${w / 2},${strokeWidth / 2} ${Math.max(0, w - strokeWidth / 2)},${Math.max(0, h - strokeWidth / 2)} ${strokeWidth / 2},${Math.max(0, h - strokeWidth / 2)}`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        ) : null}
        {ann.shape === "line" || ann.shape === "arrow" ? (
          <>
            <line
              x1={ann.lineDir === "anti" ? 0 : 0}
              y1={ann.lineDir === "anti" ? h : 0}
              x2={w}
              y2={ann.lineDir === "anti" ? 0 : h}
              stroke={ann.stroke}
              strokeWidth={Math.max(0.5, strokeWidth)}
              strokeLinecap="round"
            />
            {arrow ? (
              <>
                <line x1={arrow.tip[0]} y1={arrow.tip[1]} x2={arrow.wings[0][0]} y2={arrow.wings[0][1]} stroke={ann.stroke} strokeWidth={Math.max(0.5, strokeWidth)} strokeLinecap="round" />
                <line x1={arrow.tip[0]} y1={arrow.tip[1]} x2={arrow.wings[1][0]} y2={arrow.wings[1][1]} stroke={ann.stroke} strokeWidth={Math.max(0.5, strokeWidth)} strokeLinecap="round" />
              </>
            ) : null}
          </>
        ) : null}
      </svg>
    </div>
  );
}

function DrawPreview({ ann }: { ann: DrawAnnotation }) {
  const b = annotationBounds(ann);
  const pad = ann.strokeWidth / 2 + 1;
  const left = b.x - pad;
  const top = b.y - pad;
  const width = Math.max(1, b.w + pad * 2);
  const height = Math.max(1, b.h + pad * 2);
  let path = "";
  for (let i = 0; i + 1 < ann.points.length; i += 2) {
    const x = ann.points[i] - left;
    const y = ann.points[i + 1] - top;
    path += `${i === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)} `;
  }
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width,
        height,
        opacity: ann.opacity,
        mixBlendMode: ann.tool === "highlighter" ? "multiply" : "normal",
        pointerEvents: "none",
      }}
    >
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "block", overflow: "visible" }} aria-hidden>
        <path
          d={path.trim()}
          fill="none"
          stroke={ann.stroke}
          strokeWidth={ann.strokeWidth}
          strokeLinecap={ann.tool === "highlighter" ? "butt" : "round"}
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function HighlightPreview({ ann }: { ann: HighlightAnnotation }) {
  return (
    <div
      style={{
        ...boxStyle(ann),
        backgroundColor: ann.color,
        opacity: ann.opacity,
        mixBlendMode: "multiply",
      }}
    />
  );
}

function WhiteoutPreview({ ann }: { ann: WhiteoutAnnotation }) {
  return <div style={{ ...boxStyle(ann), backgroundColor: ann.color || "#FFFFFF", opacity: ann.opacity ?? 1 }} />;
}

function RedactionPreview({ ann }: { ann: RedactionAnnotation }) {
  return <div style={{ ...boxStyle(ann), backgroundColor: ann.color || "#000000" }} />;
}

/** Renders one annotation as a DOM/SVG preview in page display points. */
export function AnnotationView({ ann }: { ann: import("@/types/editor").Annotation }) {
  switch (ann.kind) {
    case "text":
      return <TextPreview ann={ann} />;
    case "image":
    case "signature":
      return <ImagePreview ann={ann} />;
    case "shape":
      return <ShapePreview ann={ann} />;
    case "draw":
      return <DrawPreview ann={ann} />;
    case "highlight":
      return <HighlightPreview ann={ann} />;
    case "whiteout":
      return <WhiteoutPreview ann={ann} />;
    case "redaction":
      return <RedactionPreview ann={ann} />;
    default:
      return null;
  }
}

/* -------------------------------------------------------------------------- */
/*  Selection frame with resize / rotate handles                              */
/* -------------------------------------------------------------------------- */

const HANDLES: { id: string; fx: number; fy: number; cursor: string }[] = [
  { id: "nw", fx: 0, fy: 0, cursor: "nwse-resize" },
  { id: "n", fx: 0.5, fy: 0, cursor: "ns-resize" },
  { id: "ne", fx: 1, fy: 0, cursor: "nesw-resize" },
  { id: "e", fx: 1, fy: 0.5, cursor: "ew-resize" },
  { id: "se", fx: 1, fy: 1, cursor: "nwse-resize" },
  { id: "s", fx: 0.5, fy: 1, cursor: "ns-resize" },
  { id: "sw", fx: 0, fy: 1, cursor: "nesw-resize" },
  { id: "w", fx: 0, fy: 0.5, cursor: "ew-resize" },
];

export interface SelectionOverlayProps {
  ann: import("@/types/editor").Annotation;
  zoom: number;
}

/** Blue frame around the selected object. Handles are positioned in screen pixels. */
export function SelectionOverlay({ ann, zoom }: SelectionOverlayProps) {
  const bounds = annotationBounds(ann);
  const draw = ann.kind === "draw";
  const rotation = draw ? 0 : ann.rotation;
  return (
    <div
      style={{
        position: "absolute",
        left: bounds.x * zoom,
        top: bounds.y * zoom,
        width: Math.max(1, bounds.w * zoom),
        height: Math.max(1, bounds.h * zoom),
        transform: rotation ? `rotate(${rotation}deg)` : undefined,
        transformOrigin: "center",
        zIndex: 40,
        pointerEvents: "none",
      }}
      data-selection-frame
    >
      <div className="absolute inset-0 border-[1.5px] border-primary" aria-hidden />
      {!draw
        ? HANDLES.map((handle) => (
            <span
              key={handle.id}
              data-handle={handle.id}
              aria-hidden
              className="absolute size-2.5 rounded-[3px] border-[1.5px] border-primary bg-white shadow-sm"
              style={{
                left: `${handle.fx * 100}%`,
                top: `${handle.fy * 100}%`,
                transform: "translate(-50%, -50%)",
                cursor: handle.cursor,
                pointerEvents: "auto",
              }}
            />
          ))
        : null}
      {!draw ? (
        <>
          <div aria-hidden className="absolute left-1/2 top-0 h-5 w-px -translate-x-1/2 -translate-y-full bg-primary" />
          <span
            data-handle="rotate"
            aria-hidden
            className="absolute left-1/2 top-0 flex size-3.5 -translate-x-1/2 -translate-y-[calc(100%+20px)] items-center justify-center rounded-full border-[1.5px] border-primary bg-white shadow-sm"
            style={{ cursor: "grab", pointerEvents: "auto" }}
          >
            <span className="size-1 rounded-full bg-primary" />
          </span>
        </>
      ) : null}
    </div>
  );
}
