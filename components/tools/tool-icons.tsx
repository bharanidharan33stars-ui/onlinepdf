import {
  ArrowUpDown,
  Combine,
  FileArchive,
  FileImage,
  FileLock2,
  FileOutput,
  FileText,
  Hash,
  Images,
  Image as ImageIcon,
  LockOpen,
  RotateCw,
  Scissors,
  Stamp,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { ToolIconKey } from "@/lib/tools/registry";

export const TOOL_ICONS: Record<ToolIconKey, LucideIcon> = {
  merge: Combine,
  split: Scissors,
  compress: FileArchive,
  rotate: RotateCw,
  "delete-pages": Trash2,
  "extract-pages": FileOutput,
  "reorder-pages": ArrowUpDown,
  "page-numbers": Hash,
  watermark: Stamp,
  "images-to-pdf": Images,
  "pdf-to-jpg": FileImage,
  "pdf-to-png": ImageIcon,
  protect: FileLock2,
  unlock: LockOpen,
  metadata: FileText,
};

export function ToolIcon({ icon, className }: { icon: ToolIconKey; className?: string }) {
  const Icon = TOOL_ICONS[icon];
  return <Icon aria-hidden className={className} />;
}

export type { LucideIcon };
