"use client";

import { create } from "zustand";

export interface PendingImage {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  name: string;
}

export interface ToastMessage {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
}

export interface ExportRequest {
  /** When set, only these pages are exported. */
  pageIds: string[] | null;
  /** Suggested filename (without forcing the extension). */
  fileName: string;
  /** Preset title shown in the dialog. */
  title: string;
  /** Whether this export represents "extract / download selected pages". */
  selectionOnly: boolean;
}

interface EditorUiState {
  pendingImage: PendingImage | null;
  pendingSignature: PendingImage | null;
  signatureDialogOpen: boolean;
  exportRequest: ExportRequest | null;
  shortcutsOpen: boolean;
  toasts: ToastMessage[];
  setPendingImage: (image: PendingImage | null) => void;
  setPendingSignature: (image: PendingImage | null) => void;
  openSignatureDialog: () => void;
  closeSignatureDialog: () => void;
  openExportDialog: (request: ExportRequest) => void;
  closeExportDialog: () => void;
  setShortcutsOpen: (open: boolean) => void;
  showToast: (message: string, tone?: ToastMessage["tone"]) => void;
  dismissToast: (id: number) => void;
}

let toastId = 0;

export const useEditorUiStore = create<EditorUiState>()((set) => ({
  pendingImage: null,
  pendingSignature: null,
  signatureDialogOpen: false,
  exportRequest: null,
  shortcutsOpen: false,
  toasts: [],
  setPendingImage: (image) => set({ pendingImage: image }),
  setPendingSignature: (image) => set({ pendingSignature: image }),
  openSignatureDialog: () => set({ signatureDialogOpen: true }),
  closeSignatureDialog: () => set({ signatureDialogOpen: false }),
  openExportDialog: (request) => set({ exportRequest: request }),
  closeExportDialog: () => set({ exportRequest: null }),
  setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
  showToast: (message, tone = "info") => {
    toastId += 1;
    const id = toastId;
    set((state) => ({ toasts: [...state.toasts.slice(-3), { id, message, tone }] }));
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
      }, tone === "error" ? 7000 : 4500);
    }
  },
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));
