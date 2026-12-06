import { useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import type { AlertStatus, Severity } from "../types";
import { STATUS_LABELS } from "../utils/format";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export const inputCls =
  "w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm text-fg placeholder:text-fg-muted outline-none transition-all duration-150 focus:border-accent focus:ring-2 focus:ring-accent/25 disabled:opacity-50";

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        "rounded-xl border border-border bg-surface shadow-sm transition-all duration-200 hover:border-accent/35",
        className
      )}
    >
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
};

interface Ripple {
  id: number;
  x: number;
  y: number;
}

export function Button({
  variant = "secondary",
  loading,
  className,
  children,
  disabled,
  onClick,
  ...rest
}: BtnProps) {
  const [ripples, setRipples] = useState<Ripple[]>([]);

  const styles = {
    primary:
      "bg-accent text-accent-contrast hover:bg-accent-soft font-semibold shadow-sm hover:shadow-[0_4px_18px_rgba(139,92,246,0.35)]",
    secondary: "border border-border bg-elevated text-fg hover:border-accent/60 hover:bg-accent-tint",
    ghost: "text-fg-secondary hover:bg-elevated hover:text-fg",
    danger:
      "border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20",
  }[variant];

  function handleClick(e: MouseEvent<HTMLButtonElement>) {
    if (!disabled && !loading) {
      const rect = e.currentTarget.getBoundingClientRect();
      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-3), { id, x: e.clientX - rect.left, y: e.clientY - rect.top }]);
      setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 520);
    }
    onClick?.(e);
  }

  return (
    <button
      {...rest}
      onClick={handleClick}
      disabled={disabled || loading}
      className={cx(
        "relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-lg px-3.5 py-2 text-sm transition-all duration-150 hover:-translate-y-[1px] active:translate-y-0 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
        styles,
        className
      )}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden
          style={{ left: r.x, top: r.y }}
          className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 animate-[ct-ripple_520ms_ease-out_forwards] rounded-full bg-white/35"
        />
      ))}
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-12 text-sm text-fg-muted">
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
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-accent-tint text-accent">
        <Inbox className="h-6 w-6" />
      </div>
      <h3 className="font-display text-lg font-semibold text-fg">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h3 className="font-display text-lg font-semibold text-fg">Something went wrong</h3>
      <p className="mt-1 max-w-lg text-sm text-fg-muted">{message}</p>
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
    <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-200">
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
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-border/70 pb-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-fg-muted">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

const SEV_STYLES: Record<Severity, string> = {
  critical: "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300",
  high: "border-orange-500/40 bg-orange-500/12 text-orange-700 dark:text-orange-300",
  medium: "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300",
  low: "border-violet-500/40 bg-violet-500/12 text-violet-700 dark:text-violet-300",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize whitespace-nowrap",
        SEV_STYLES[severity] ?? "border-border bg-elevated text-fg-secondary"
      )}
    >
      {severity}
    </span>
  );
}

export function StatusBadge({ status }: { status: AlertStatus }) {
  const tone =
    status === "open"
      ? "border-violet-500/40 bg-violet-500/12 text-violet-700 dark:text-violet-300"
      : status === "investigating"
      ? "border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300"
      : status === "resolved" || status === "reviewed"
      ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
      : "border-border bg-elevated text-fg-muted";
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        tone
      )}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function ProgressBar({ value }: { value: number | null }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
      {value === null ? (
        <div className="h-full w-1/3 animate-pulse rounded-full bg-accent/70" />
      ) : (
        <div
          className="h-full rounded-full bg-accent transition-all duration-300"
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      )}
    </div>
  );
}
