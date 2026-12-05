import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { dashboardApi } from "../api/services";
import { useAsync } from "../hooks/useAsync";
import { Button, Card, EmptyState, ErrorState, PageHeader, SeverityBadge, Spinner } from "../components/ui";
import { CHART_PALETTE, SEVERITY_COLORS, formatDateTime, formatNumber } from "../utils/format";
import type { Severity } from "../types";

const tooltipStyle = {
  backgroundColor: "#0d1424",
  border: "1px solid #22304d",
  borderRadius: 6,
  color: "#e2e8f0",
  fontSize: 12,
};

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <Card className="p-4">
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-2 text-2xl font-semibold" style={{ color: color ?? "#f1f5f9" }}>
        {formatNumber(value)}
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { data, error, loading, reload } = useAsync(() => dashboardApi.get(), []);

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Live summary of your analysed logs and detections."
        actions={<Button onClick={reload}>Refresh</Button>}
      />

      {loading && <Spinner label="Loading dashboard…" />}
      {error && (
        <Card>
          <ErrorState message={error} onRetry={reload} />
        </Card>
      )}

      {data && data.total_files === 0 && data.total_entries === 0 && data.suspicious_entries === 0 && (
        <Card>
          <EmptyState
            title="No analyses yet"
            description="Upload a log file to see detections, trends and alerts here."
            action={
              <Link to="/upload">
                <Button variant="primary">Upload a log file</Button>
              </Link>
            }
          />
        </Card>
      )}

      {data && !(data.total_files === 0 && data.total_entries === 0 && data.suspicious_entries === 0) && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <Stat label="Log files analysed" value={data.total_files} />
            <Stat label="Log entries processed" value={data.total_entries} />
            <Stat label="Suspicious entries" value={data.suspicious_entries} color="#22d3ee" />
          </div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {(["critical", "high", "medium", "low"] as Severity[]).map((s) => (
              <Stat
                key={s}
                label={`${s} alerts`}
                value={data.severity_counts?.[s] ?? 0}
                color={SEVERITY_COLORS[s]}
              />
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="p-4 lg:col-span-2">
              <h2 className="mb-3 text-sm font-semibold text-slate-100">Threat distribution</h2>
              {data.category_distribution.length === 0 ? (
                <EmptyState title="No threats categorised" />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={data.category_distribution}
                        dataKey="count"
                        nameKey="category"
                        innerRadius={55}
                        outerRadius={90}
                        stroke="#111a2e"
                      >
                        {data.category_distribution.map((_, i) => (
                          <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
              <ul className="mt-2 space-y-1 text-xs text-slate-400">
                {data.category_distribution.map((c, i) => (
                  <li key={c.category} className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: CHART_PALETTE[i % CHART_PALETTE.length] }}
                    />
                    {c.category} <span className="ml-auto text-slate-300">{c.count}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-4 lg:col-span-3">
              <h2 className="mb-3 text-sm font-semibold text-slate-100">Daily detection trend</h2>
              {data.daily_trend.length === 0 ? (
                <EmptyState title="No trend data yet" />
              ) : (
                <div className="h-72">
                  <ResponsiveContainer>
                    <AreaChart data={data.daily_trend}>
                      <defs>
                        <linearGradient id="trend" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="#22304d" strokeDasharray="3 3" />
                      <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Area type="monotone" dataKey="count" stroke="#22d3ee" fill="url(#trend)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <h2 className="mb-3 text-sm font-semibold text-slate-100">Recent analysis activity</h2>
              {data.recent_analyses.length === 0 ? (
                <EmptyState title="No recent analyses" />
              ) : (
                <ul className="divide-y divide-ink-600">
                  {data.recent_analyses.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <div className="min-w-0">
                        <div className="truncate text-slate-100">{a.filename}</div>
                        <div className="text-xs text-slate-500">{formatDateTime(a.created_at)}</div>
                      </div>
                      <div className="shrink-0 text-right text-xs">
                        <div className="capitalize text-slate-300">{a.status}</div>
                        <div className="text-slate-500">{formatNumber(a.suspicious_count)} suspicious</div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-100">Latest security alerts</h2>
                <Link to="/alerts" className="text-xs text-accent hover:underline">
                  View all
                </Link>
              </div>
              {data.latest_alerts.length === 0 ? (
                <EmptyState title="No alerts" />
              ) : (
                <ul className="divide-y divide-ink-600">
                  {data.latest_alerts.map((al) => (
                    <li key={al.id} className="py-2 text-sm">
                      <Link to={`/alerts?open=${al.id}`} className="flex items-start gap-3 hover:opacity-90">
                        <SeverityBadge severity={al.severity} />
                        <div className="min-w-0">
                          <div className="text-slate-100">{al.category}</div>
                          <div className="truncate font-mono text-xs text-slate-500">{al.log_entry}</div>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
