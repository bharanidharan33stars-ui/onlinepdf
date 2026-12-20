import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, ShieldCheck, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export type AlertTone = "info" | "success" | "warning" | "error" | "privacy";

const TONES: Record<AlertTone, { box: string; icon: string; Icon: typeof Info }> = {
  info: { box: "border-blue-200 bg-blue-50/70 text-blue-950", icon: "text-primary", Icon: Info },
  success: { box: "border-green-200 bg-green-50/80 text-green-950", icon: "text-success", Icon: CheckCircle2 },
  warning: { box: "border-amber-200 bg-amber-50/80 text-amber-950", icon: "text-amber-600", Icon: TriangleAlert },
  error: { box: "border-red-200 bg-red-50/80 text-red-950", icon: "text-danger", Icon: AlertCircle },
  privacy: { box: "border-emerald-200 bg-emerald-50/70 text-emerald-950", icon: "text-success", Icon: ShieldCheck },
};

export function Alert({
  tone = "info",
  title,
  children,
  className,
  icon,
  role,
}: {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  icon?: ReactNode;
  role?: "alert" | "status";
}) {
  const config = TONES[tone];
  const Icon = config.Icon;
  return (
    <div role={role ?? (tone === "error" ? "alert" : undefined)} className={cn("flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] leading-relaxed", config.box, className)}>
      {icon ?? <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", config.icon)} />}
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={cn(title && "mt-0.5", "opacity-90")}>{children}</div> : null}
      </div>
    </div>
  );
}

export function ProgressBar({ value, label, className }: { value: number; label?: string; className?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <div className="flex items-center justify-between text-xs text-muted">
          <span>{label}</span>
          <span className="font-mono tabular-nums">{pct}%</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={label ?? "Progress"}
        className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
      >
        <div className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span role={label ? "status" : undefined} aria-label={label} className={cn("inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent", className)} />
  );
}

/** Small pill badge. */
export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "blue" | "green" | "amber" | "red"; className?: string }) {
  const tones = {
    neutral: "bg-slate-100 text-slate-600",
    blue: "bg-blue-50 text-primary ring-1 ring-inset ring-blue-100",
    green: "bg-green-50 text-success ring-1 ring-inset ring-green-100",
    amber: "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-100",
    red: "bg-red-50 text-danger ring-1 ring-inset ring-red-100",
  } as const;
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", tones[tone], className)}>{children}</span>;
}

/** Skeleton shimmering block. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("page-skeleton rounded-lg", className)} />;
}

/** Friendly empty state panel. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-surface/60 px-6 py-10 text-center", className)}>
      {icon ? <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-white text-primary shadow-sm ring-1 ring-line">{icon}</div> : null}
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
