"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { COLOR_SWATCHES } from "@/lib/config";
import { cn, isValidHexColor } from "@/lib/utils";

export interface ColorFieldProps {
  value: string;
  onChange: (color: string) => void;
  swatches?: readonly string[];
  label?: string;
  className?: string;
  columns?: 5 | 6 | 7 | 8;
}

/** Compact swatch palette with a custom color picker fallback. */
export function ColorField({ value, onChange, swatches = COLOR_SWATCHES, label = "Color", className, columns = 7 }: ColorFieldProps) {
  const current = value.toLowerCase();
  const isPreset = swatches.some((s) => s.toLowerCase() === current);
  return (
    <div className={cn("space-y-2", className)} role="group" aria-label={label}>
      <div className={cn("grid gap-1.5", columns === 5 && "grid-cols-5", columns === 6 && "grid-cols-6", columns === 7 && "grid-cols-7", columns === 8 && "grid-cols-8")}>
        {swatches.map((color) => {
          const active = color.toLowerCase() === current;
          return (
            <button
              key={color}
              type="button"
              title={color}
              aria-label={`${label} ${color}`}
              aria-pressed={active}
              onClick={() => onChange(color)}
              className={cn(
                "relative flex aspect-square w-full items-center justify-center rounded-lg border transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary",
                active ? "border-primary ring-2 ring-primary/30" : "border-slate-200",
              )}
              style={{ backgroundColor: color }}
            >
              {active ? (
                <Check aria-hidden className="size-3.5 drop-shadow" strokeWidth={3} style={{ color: isLightColor(color) ? "#0f172a" : "#ffffff" }} />
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <label className="relative size-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-line shadow-sm" title="Pick a custom color">
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-white mix-blend-difference">+</span>
          <input
            type="color"
            aria-label={`Custom ${label.toLowerCase()}`}
            value={isValidHexColor(value) && value.length === 7 ? value : "#000000"}
            onChange={(event) => onChange(event.target.value.toUpperCase())}
            className="size-10 -translate-x-1 -translate-y-1 cursor-pointer border-0 bg-transparent p-0"
          />
          {!isPreset && isValidHexColor(value) ? <span aria-hidden className="pointer-events-none absolute inset-0 rounded-lg ring-2 ring-primary" /> : null}
        </label>
        <span className="font-mono text-xs uppercase text-muted">{isValidHexColor(value) ? value : "#000000"}</span>
      </div>
    </div>
  );
}

/** Returns true for light colors that need dark text/icons on top. */
export function isLightColor(hex: string): boolean {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  title?: string;
}

export interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  size?: "sm" | "md";
  fullWidth?: boolean;
}

/** Accessible single-choice segmented control. */
export function Segmented<T extends string>({ options, value, onChange, ariaLabel, className, size = "md", fullWidth = true }: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn("inline-flex rounded-xl bg-slate-100 p-1", fullWidth ? "flex w-full" : "w-auto", className)}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-all",
              size === "sm" ? "h-7 px-2 text-xs" : "h-8 px-3 text-[13px]",
              active ? "bg-white text-ink shadow-sm ring-1 ring-slate-900/5" : "text-muted hover:text-ink",
            )}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
