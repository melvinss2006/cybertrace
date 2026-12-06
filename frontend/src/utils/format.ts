export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

export function formatNumber(n?: number | null): string {
  return typeof n === "number" ? n.toLocaleString() : "—";
}

export const SEVERITY_COLORS: Record<string, string> = {
  critical: "#e11d48",
  high: "#ea580c",
  medium: "#d97706",
  low: "#7c3aed",
};

export const CHART_PALETTE = [
  "#8b5cf6",
  "#ec4899",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#6366f1",
  "#f43f5e",
];

export const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  reviewed: "Reviewed",
  investigating: "Investigating",
  resolved: "Resolved",
  false_positive: "False positive",
};
