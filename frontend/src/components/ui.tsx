import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import type { AlertStatus, Severity } from "../types";
import { STATUS_LABELS } from "../utils/format";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export const inputCls =
  "w-full rounded border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-accent focus:ring-1 focus:ring-accent disabled:opacity-50";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("rounded-md border border-ink-600 bg-ink-800 shadow-sm", className)}>
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
};

export function Button({ variant = "secondary", loading, className, children, disabled, ...rest }: BtnProps) {
  const styles = {
    primary: "bg-accent text-ink-900 hover:bg-cyan-300 font-semibold",
    secondary: "border border-ink-600 bg-ink-700 text-slate-100 hover:border-accent/60",
    ghost: "text-slate-300 hover:bg-ink-700",
    danger: "border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20",
  }[variant];
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded px-3 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        styles,
        className
      )}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
      <Loader2 className="h-5 w-5 animate-spin text-accent" />
      {label ?? "Loading…"}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <Inbox className="mb-3 h-9 w-9 text-slate-500" />
      <h3 className="text-base font-semibold text-slate-100">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-slate-400">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <AlertTriangle className="mb-3 h-9 w-9 text-amber-400" />
      <h3 className="text-base font-semibold text-slate-100">Something went wrong</h3>
      <p className="mt-1 max-w-lg text-sm text-slate-400">{message}</p>
      {onRetry && (
        <Button className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function InlineError({ message }: { message: string }) {
  return (
    <div className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
      {message}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-slate-50">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

const SEV_STYLES: Record<Severity, string> = {
  critical: "bg-red-500/15 text-red-300 border-red-500/40",
  high: "bg-orange-500/15 text-orange-300 border-orange-500/40",
  medium: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  low: "bg-blue-500/15 text-blue-300 border-blue-500/40",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={cx(
        "inline-block rounded border px-2 py-0.5 text-xs font-medium capitalize",
        SEV_STYLES[severity] ?? "border-ink-600 text-slate-300"
      )}
    >
      {severity}
    </span>
  );
}

export function StatusBadge({ status }: { status: AlertStatus }) {
  const tone =
    status === "open"
      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
      : status === "resolved" || status === "reviewed"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
      : "border-ink-600 bg-ink-700 text-slate-300";
  return (
    <span className={cx("inline-block rounded border px-2 py-0.5 text-xs", tone)}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function ProgressBar({ value }: { value: number | null }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded bg-ink-700">
      {value === null ? (
        <div className="h-full w-1/3 animate-pulse rounded bg-accent/70" />
      ) : (
        <div
          className="h-full rounded bg-accent transition-all duration-300"
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      )}
    </div>
  );
}
