"use client";

import { useEditorUiStore } from "@/lib/editor/ui-store";
import { Modal } from "@/components/ui/modal";
import { isMac } from "@/lib/utils";

const SECTIONS: { title: string; items: { keys: string; action: string }[] }[] = [
  {
    title: "General",
    items: [
      { keys: "Mod + Z", action: "Undo" },
      { keys: "Mod + Shift + Z", action: "Redo" },
      { keys: "Mod + S", action: "Download / export" },
      { keys: "Mod + +", action: "Zoom in" },
      { keys: "Mod + −", action: "Zoom out" },
      { keys: "Mod + 0", action: "Reset zoom to 100%" },
      { keys: "Shift + ?", action: "Show this shortcut list" },
    ],
  },
  {
    title: "Selection",
    items: [
      { keys: "Delete / Backspace", action: "Delete the selected object" },
      { keys: "Arrow keys", action: "Nudge the selected object" },
      { keys: "Shift + Arrows", action: "Nudge faster (10 pt)" },
      { keys: "Escape", action: "Deselect / return to the select tool" },
      { keys: "Double-click text", action: "Edit a text object" },
      { keys: "Mod + Enter", action: "Finish editing text" },
    ],
  },
  {
    title: "Pages",
    items: [
      { keys: "Mod + Click thumbnail", action: "Select multiple pages" },
      { keys: "Drag thumbnail", action: "Reorder pages" },
    ],
  },
];

/** Keyboard shortcut reference. */
export function ShortcutsDialog() {
  const open = useEditorUiStore((s) => s.shortcutsOpen);
  const setOpen = useEditorUiStore((s) => s.setShortcutsOpen);
  // Computed while rendering (not at module scope) to avoid hydration mismatches.
  const modKey = isMac() ? "⌘" : "Ctrl";

  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Keyboard shortcuts" description="Work faster without leaving the keyboard." size="lg">
      <div className="space-y-5">
        {SECTIONS.map((section) => (
          <section key={section.title}>
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">{section.title}</h3>
            <dl className="mt-2 divide-y divide-line rounded-xl border border-line bg-white">
              {section.items.map((item) => (
                <div key={item.keys} className="flex items-center justify-between gap-3 px-3 py-2">
                  <dt className="text-[13px] text-ink">{item.action}</dt>
                  <dd className="shrink-0 rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                    {item.keys.replaceAll("Mod", modKey)}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
