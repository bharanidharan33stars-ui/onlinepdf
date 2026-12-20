"use client";

import { useRef, type ChangeEvent } from "react";
import {
  Eraser,
  Highlighter,
  ImagePlus,
  MousePointer2,
  PaintBucket,
  PenLine,
  ShieldAlert,
  Shapes,
  Signature,
  TextSelect,
  Type,
  type LucideIcon,
} from "lucide-react";
import type { ActiveTool } from "@/types/editor";
import { useEditorStore } from "@/lib/editor/editor-store";
import { useEditorUiStore } from "@/lib/editor/ui-store";
import { loadImageFile } from "@/lib/editor/image-loader";
import { cn } from "@/lib/utils";
import { MAX_IMAGE_SIZE_BYTES, MAX_IMAGE_SIZE_MB } from "@/lib/config";

interface ToolDef {
  id: ActiveTool;
  label: string;
  hint: string;
  icon: LucideIcon;
}

const TOOLS: ToolDef[] = [
  { id: "select", label: "Select", hint: "Select, move and resize objects", icon: MousePointer2 },
  { id: "text", label: "Text", hint: "Add text to the page", icon: Type },
  { id: "image", label: "Image", hint: "Insert a PNG or JPEG image", icon: ImagePlus },
  { id: "signature", label: "Sign", hint: "Draw or upload a signature", icon: Signature },
  { id: "pen", label: "Draw", hint: "Freehand pen", icon: PenLine },
  { id: "highlighter", label: "Marker", hint: "Freehand highlighter", icon: Highlighter },
  { id: "shape", label: "Shapes", hint: "Rectangle, ellipse, triangle, line or arrow", icon: Shapes },
  { id: "highlight", label: "Highlight", hint: "Highlight text or a rectangular area", icon: TextSelect },
  { id: "whiteout", label: "Whiteout", hint: "Visually cover content (not removed)", icon: PaintBucket },
  { id: "redaction", label: "Redact", hint: "Permanently remove content on export", icon: ShieldAlert },
  { id: "eraser", label: "Erase", hint: "Remove objects you added", icon: Eraser },
];

export interface ToolRailProps {
  /** "rail" = vertical desktop rail, "bottom" = mobile bottom bar. */
  variant: "rail" | "bottom";
  className?: string;
}

/** Tool chooser. Renders as a vertical rail on desktop and a horizontal bar on mobile. */
export function ToolRail({ variant, className }: ToolRailProps) {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const pendingImage = useEditorUiStore((s) => s.pendingImage);
  const pendingSignature = useEditorUiStore((s) => s.pendingSignature);
  const setPendingImage = useEditorUiStore((s) => s.setPendingImage);
  const openSignatureDialog = useEditorUiStore((s) => s.openSignatureDialog);
  const showToast = useEditorUiStore((s) => s.showToast);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const handleImageFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const loaded = await loadImageFile(file, { maxSizeBytes: MAX_IMAGE_SIZE_BYTES });
      setPendingImage({
        src: loaded.src,
        naturalWidth: loaded.naturalWidth,
        naturalHeight: loaded.naturalHeight,
        name: loaded.name,
      });
      setActiveTool("image");
      showToast("Click the page to place the image.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "That image could not be loaded.", "error");
    }
  };

  const onToolClick = (tool: ToolDef) => {
    if (tool.id === "image") {
      if (pendingImage) setActiveTool("image");
      else imageInputRef.current?.click();
      return;
    }
    if (tool.id === "signature") {
      if (pendingSignature) setActiveTool("signature");
      else openSignatureDialog();
      return;
    }
    setActiveTool(tool.id);
  };

  const isBottom = variant === "bottom";

  return (
    <nav
      aria-label="Editing tools"
      className={cn(
        "flex shrink-0 bg-white",
        isBottom
          ? "items-stretch gap-0.5 overflow-x-auto border-t border-line px-1.5 pb-[max(env(safe-area-inset-bottom),0.375rem)] pt-1.5 editor-scroll"
          : "flex-col items-center gap-0.5 overflow-y-auto border-r border-line py-2 editor-scroll",
        className,
      )}
    >
      {TOOLS.map((tool) => {
        const Icon = tool.icon;
        const active = activeTool === tool.id;
        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => onToolClick(tool)}
            aria-pressed={active}
            title={`${tool.label} — ${tool.hint}`}
            className={cn(
              "group relative flex shrink-0 items-center justify-center rounded-xl transition-colors",
              isBottom ? "h-14 min-w-[52px] flex-col gap-0.5 px-1.5" : "size-12 flex-col gap-0.5",
              active ? "bg-primary-soft text-primary" : "text-slate-500 hover:bg-slate-100 hover:text-ink",
            )}
          >
            <Icon aria-hidden className={cn("shrink-0", isBottom ? "size-5" : "size-[19px]")} strokeWidth={active ? 2.2 : 2} />
            <span className={cn("leading-none", isBottom ? "text-[9.5px]" : "text-[9px]", active ? "font-semibold" : "font-medium")}>
              {tool.label}
            </span>
            {tool.id === "image" && pendingImage ? (
              <span aria-hidden className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />
            ) : null}
            {tool.id === "signature" && pendingSignature ? (
              <span aria-hidden className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />
            ) : null}
          </button>
        );
      })}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="sr-only"
        aria-label="Choose an image to insert"
        onChange={(event) => void handleImageFile(event)}
      />
      <span className="sr-only">Maximum image size: {MAX_IMAGE_SIZE_MB} MB</span>
    </nav>
  );
}
