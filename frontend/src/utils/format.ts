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
  critical: "#f87171",
  high: "#fb923c",
  medium: "#fbbf24",
  low: "#60a5fa",
};

export const CHART_PALETTE = [
  "#22d3ee",
  "#34d399",
  "#a78bfa",
  "#fbbf24",
  "#fb7185",
  "#60a5fa",
  "#f472b6",
];

export const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  reviewed: "Reviewed",
  investigating: "Investigating",
  resolved: "Resolved",
  false_positive: "False positive",
};
