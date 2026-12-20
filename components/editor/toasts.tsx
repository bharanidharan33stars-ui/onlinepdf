"use client";

import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useEditorUiStore, type ToastMessage } from "@/lib/editor/ui-store";
import { cn } from "@/lib/utils";

const TONE_STYLES: Record<ToastMessage["tone"], { box: string; icon: typeof Info }> = {
  info: { box: "border-slate-200 bg-white text-ink", icon: Info },
  success: { box: "border-green-200 bg-green-50 text-green-950", icon: CircleCheck },
  error: { box: "border-red-200 bg-red-50 text-red-950", icon: CircleAlert },
};

/** Stack of transient notifications (bottom center, above the mobile tool bar). */
export function Toasts() {
  const toasts = useEditorUiStore((s) => s.toasts);
  const dismissToast = useEditorUiStore((s) => s.dismissToast);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[120] flex flex-col items-center gap-2 px-4 md:bottom-6"
      aria-live="polite"
      role="status"
    >
      {toasts.map((toast) => {
        const { box, icon: Icon } = TONE_STYLES[toast.tone];
        return (
          <div
            key={toast.id}
            className={cn(
              "pointer-events-auto flex w-full max-w-md animate-slide-up items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-medium shadow-pop",
              box,
            )}
          >
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
            <p className="min-w-0 flex-1 leading-snug">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="-mr-1 -mt-0.5 rounded-md p-1 opacity-60 transition-opacity hover:opacity-100"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
