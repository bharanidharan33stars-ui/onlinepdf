"use client";

import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Eraser, ImageUp, PenLine, Upload } from "lucide-react";
import { MAX_SIGNATURE_SIZE_MB } from "@/lib/config";
import { useEditorStore } from "@/lib/editor/editor-store";
import { useEditorUiStore } from "@/lib/editor/ui-store";
import { loadImageFile } from "@/lib/editor/image-loader";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";

const PAD_WIDTH = 900;
const PAD_HEIGHT = 280;

interface UploadedSignature {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  name: string;
}

function trimCanvas(canvas: HTMLCanvasElement): { src: string; width: number; height: number } | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  const pad = 12;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const outCtx = out.getContext("2d");
  if (!outCtx) return null;
  outCtx.drawImage(canvas, minX, minY, w, h, 0, 0, w, h);
  return { src: out.toDataURL("image/png"), width: w, height: h };
}

/** Draw-with-mouse/touch or upload a signature image. */
export function SignatureDialog() {
  const open = useEditorUiStore((s) => s.signatureDialogOpen);
  const close = useEditorUiStore((s) => s.closeSignatureDialog);
  const setPendingSignature = useEditorUiStore((s) => s.setPendingSignature);
  const showToast = useEditorUiStore((s) => s.showToast);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"draw" | "upload">("draw");
  const [hasInk, setHasInk] = useState(false);
  const [uploaded, setUploaded] = useState<UploadedSignature | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode("draw");
    setHasInk(false);
    setUploaded(null);
    setError(null);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0f172a";
    }
  }, [open]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    drawingRef.current = true;
    lastRef.current = point;
    const ctx = event.currentTarget.getContext("2d");
    if (!ctx) return;
    ctx.beginPath();
    ctx.arc(point.x, point.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
    setHasInk(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    const last = lastRef.current;
    const ctx = event.currentTarget.getContext("2d");
    if (!ctx || !last) return;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    lastRef.current = point;
  };

  const endStroke = () => {
    drawingRef.current = false;
    lastRef.current = null;
  };

  const clearPad = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  };

  const onUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    try {
      const loaded = await loadImageFile(file, {
        maxSide: 1200,
        maxSizeBytes: MAX_SIGNATURE_SIZE_MB * 1024 * 1024,
        allowGifWebp: true,
      });
      setUploaded({ src: loaded.src, naturalWidth: loaded.naturalWidth, naturalHeight: loaded.naturalHeight, name: loaded.name });
    } catch (err) {
      setError(err instanceof Error ? err.message : "That image could not be loaded.");
    }
  };

  const save = () => {
    if (mode === "draw") {
      const canvas = canvasRef.current;
      if (!canvas || !hasInk) return;
      const trimmed = trimCanvas(canvas);
      if (!trimmed) {
        setError("Draw your signature first.");
        return;
      }
      setPendingSignature({ src: trimmed.src, naturalWidth: trimmed.width, naturalHeight: trimmed.height, name: "drawn-signature.png" });
    } else {
      if (!uploaded) {
        setError("Choose a signature image first.");
        return;
      }
      setPendingSignature(uploaded);
    }
    close();
    setActiveTool("signature");
    showToast("Click the page to place your signature.");
  };

  const canSave = mode === "draw" ? hasInk : uploaded !== null;

  return (
    <Modal
      open={open}
      onClose={close}
      title="Add your signature"
      description="Draw with a mouse or finger, or upload an image. Nothing leaves your device."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!canSave} leftIcon={<PenLine aria-hidden className="size-4" />}>
            Use signature
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented
          ariaLabel="Signature source"
          value={mode}
          onChange={setMode}
          options={[
            { value: "draw", label: "Draw", icon: <PenLine aria-hidden className="size-3.5" /> },
            { value: "upload", label: "Upload image", icon: <Upload aria-hidden className="size-3.5" /> },
          ]}
        />

        {mode === "draw" ? (
          <div>
            <div className="relative overflow-hidden rounded-xl border border-line bg-white">
              <div aria-hidden className="pointer-events-none absolute inset-x-8 bottom-12 border-b border-dashed border-slate-300" />
              <canvas
                ref={canvasRef}
                width={PAD_WIDTH}
                height={PAD_HEIGHT}
                aria-label="Signature drawing pad"
                className="block h-auto w-full cursor-crosshair touch-none"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endStroke}
                onPointerCancel={endStroke}
                onPointerLeave={endStroke}
              />
              {!hasInk ? (
                <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-medium text-slate-400">
                  Sign here
                </span>
              ) : null}
            </div>
            <div className="mt-2 flex items-center justify-between">
              <p className="text-xs text-muted">Use a mouse, trackpad, finger or stylus.</p>
              <Button variant="ghost" size="sm" onClick={clearPad} leftIcon={<Eraser aria-hidden className="size-3.5" />}>
                Clear
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" aria-label="Signature image file" onChange={(event) => void onUpload(event)} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line bg-surface/60 px-6 py-8 text-center transition-colors hover:border-primary/50 hover:bg-primary-soft/40"
            >
              <ImageUp aria-hidden className="size-7 text-primary" />
              <span className="text-sm font-semibold text-ink">Choose a signature image</span>
              <span className="text-xs text-muted">PNG, JPEG, GIF or WebP · max {MAX_SIGNATURE_SIZE_MB} MB · transparent PNG works best</span>
            </button>
            {uploaded ? (
              <div className="checkerboard flex items-center justify-center rounded-xl border border-line p-4">
                {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
                <img src={uploaded.src} alt="Signature preview" className="max-h-32 w-auto max-w-full object-contain" />
              </div>
            ) : null}
          </div>
        )}

        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
