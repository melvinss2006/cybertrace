import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Cell, Pie, PieChart, ResponsiveContainer, Sector, Tooltip } from "recharts";
import { RefreshCw } from "lucide-react";
import { dashboardApi } from "../api/services";
import { useAsync } from "../hooks/useAsync";
import { Button, Card, EmptyState, ErrorState, PageHeader, SeverityBadge, Spinner } from "../components/ui";
import { CHART_PALETTE, SEVERITY_COLORS, formatDateTime, formatNumber } from "../utils/format";
import type { Severity } from "../types";

function useCountUp(target: number, durationMs = 550) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return val;
}

function Stat({
  label,
  value,
  color,
  delay = 0,
}: {
  label: string;
  value: number;
  color?: string;
  delay?: number;
}) {
  const animated = useCountUp(value);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay }}
    >
      <Card className="p-4 transition-transform duration-150 hover:-translate-y-0.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{label}</div>
        <div
          className="mt-2 font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl"
          style={color ? { color } : undefined}
        >
          {formatNumber(animated)}
        </div>
      </Card>
    </motion.div>
  );
}

interface PieTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    payload?: { category: string; count: number; pct: string; fill: string };
  }>;
}

function CustomPieTooltip({ active, payload }: PieTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-xl">
      <div className="flex items-center gap-2 font-semibold text-fg">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.fill }} />
        <span className="capitalize">{item.category.replace(/_/g, " ")}</span>
      </div>
      <div className="mt-1 text-fg-secondary">
        <span className="font-mono font-semibold text-fg">{formatNumber(item.count)}</span> alerts ({item.pct}%)
      </div>
    </div>
  );
}

function renderActiveSlice(props: any) {
  const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } = props;
  return (
    <g>
      <Sector
        cx={cx}
        cy={cy}
        innerRadius={innerRadius - 2}
        outerRadius={outerRadius + 6}
        startAngle={startAngle}
        endAngle={endAngle}
        fill={fill}
        stroke="var(--bg-surface)"
        strokeWidth={2}
      />
    </g>
  );
}

export default function Dashboard() {
  const { data, error, loading, reload } = useAsync(() => dashboardApi.get(), []);
  const [activeIndex, setActiveIndex] = useState<number | undefined>(undefined);

  const totalCategoryAlerts = (data?.category_distribution ?? []).reduce((acc, c) => acc + c.count, 0);
  const chartData = (data?.category_distribution ?? []).map((c, idx) => ({
    ...c,
    pct: totalCategoryAlerts > 0 ? ((c.count / totalCategoryAlerts) * 100).toFixed(1) : "0.0",
    fill: CHART_PALETTE[idx % CHART_PALETTE.length],
  }));

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Live summary of your analysed logs, severities, and security detections."
        actions={
          <Button onClick={reload}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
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
            description="Upload a log file to see detections, threat distributions, and security alerts here."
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
          {/* Primary Volume KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Stat label="Log files analysed" value={data.total_files} delay={0} />
            <Stat label="Log entries processed" value={data.total_entries} delay={0.04} />
            <Stat
              label="Suspicious entries"
              value={data.suspicious_entries}
              color="var(--accent)"
              delay={0.08}
            />
          </div>

          {/* Severity Breakdown KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {(["critical", "high", "medium", "low"] as Severity[]).map((s, idx) => (
              <Stat
                key={s}
                label={`${s} alerts`}
                value={data.severity_counts?.[s] ?? 0}
                color={SEVERITY_COLORS[s]}
                delay={0.1 + idx * 0.03}
              />
            ))}
          </div>

          {/* Threat Distribution (Donut + Clean Legend) */}
          <Card className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold text-fg">Threat distribution</h2>
                <p className="text-xs text-fg-muted">
                  Hover or select a category to inspect alert counts and share.
                </p>
              </div>
              <span className="rounded-full border border-border bg-elevated px-3 py-1 text-xs font-medium text-fg-secondary">
                {formatNumber(totalCategoryAlerts)} total categorised alerts
              </span>
            </div>

            {chartData.length === 0 ? (
              <EmptyState title="No threats categorised" />
            ) : (
              <div className="grid items-center gap-6 md:grid-cols-5">
                <div className="relative h-64 md:col-span-2">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={chartData}
                        dataKey="count"
                        nameKey="category"
                        innerRadius={58}
                        outerRadius={92}
                        paddingAngle={2}
                        stroke="var(--bg-surface)"
                        strokeWidth={2}
                        activeIndex={activeIndex}
                        activeShape={renderActiveSlice}
                        onMouseEnter={(_, index) => setActiveIndex(index)}
                        onMouseLeave={() => setActiveIndex(undefined)}
                        onClick={(_, index) =>
                          setActiveIndex((prev) => (prev === index ? undefined : index))
                        }
                      >
                        {chartData.map((entry, i) => (
                          <Cell key={entry.category} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomPieTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  {/* Center readout for active or total */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[11px] uppercase tracking-wider text-fg-muted">
                      {activeIndex !== undefined
                        ? chartData[activeIndex]?.category.replace(/_/g, " ")
                        : "Total"}
                    </span>
                    <span className="font-display text-2xl font-bold text-fg">
                      {activeIndex !== undefined
                        ? formatNumber(chartData[activeIndex]?.count)
                        : formatNumber(totalCategoryAlerts)}
                    </span>
                  </div>
                </div>

                <ul className="space-y-2.5 md:col-span-3">
                  {chartData.map((c, i) => {
                    const isHovered = activeIndex === i;
                    return (
                      <li
                        key={c.category}
                        onMouseEnter={() => setActiveIndex(i)}
                        onMouseLeave={() => setActiveIndex(undefined)}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                          isHovered
                            ? "border-accent/60 bg-accent-tint"
                            : "border-border bg-muted/60 hover:border-border"
                        }`}
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ background: c.fill }}
                        />
                        <span className="font-medium capitalize text-fg">
                          {c.category.replace(/_/g, " ")}
                        </span>
                        <div className="ml-auto flex items-center gap-3 font-mono text-xs">
                          <span className="font-semibold text-fg">{formatNumber(c.count)}</span>
                          <span className="w-12 text-right text-fg-muted">{c.pct}%</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </Card>

          {/* Recent Analysis Activity & Latest Security Alerts */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-fg">Recent analysis activity</h2>
                <Link to="/reports" className="text-xs font-semibold text-accent hover:underline">
                  All reports
                </Link>
              </div>
              {data.recent_analyses.length === 0 ? (
                <EmptyState title="No recent analyses" />
              ) : (
                <ul className="divide-y divide-border/70">
                  {data.recent_analyses.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-fg" title={a.filename}>
                          {a.filename}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                          <span>{formatDateTime(a.created_at)}</span>
                          <span>·</span>
                          <span>{formatNumber(a.total_entries)} entries</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="rounded-full border border-border bg-elevated px-2.5 py-0.5 text-[11px] font-medium capitalize text-fg-secondary">
                          {a.status}
                        </span>
                        <span className="font-mono text-xs text-fg-muted">
                          {formatNumber(a.suspicious_count)} alerts
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-fg">Latest security alerts</h2>
                <Link to="/alerts" className="text-xs font-semibold text-accent hover:underline">
                  View all
                </Link>
              </div>
              {data.latest_alerts.length === 0 ? (
                <EmptyState title="No alerts" />
              ) : (
                <ul className="divide-y divide-border/70">
                  {data.latest_alerts.map((al) => (
                    <li key={al.id} className="py-3">
                      <Link
                        to={`/alerts?open=${al.id}`}
                        className="block rounded-lg px-2 py-1 -mx-2 transition-colors hover:bg-elevated/70"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <SeverityBadge severity={al.severity} />
                          <span className="rounded bg-elevated px-2 py-0.5 text-[11px] font-medium capitalize text-fg-secondary">
                            {al.category.replace(/_/g, " ")}
                          </span>
                          {al.source_ip && (
                            <span className="font-mono text-[11px] text-fg-muted">{al.source_ip}</span>
                          )}
                          <span className="ml-auto text-[11px] text-fg-muted">
                            {formatDateTime(al.timestamp)}
                          </span>
                        </div>
                        <p
                          className="mt-1.5 line-clamp-1 font-mono text-xs text-fg-muted"
                          title={al.log_entry}
                        >
                          {al.log_entry}
                        </p>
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
