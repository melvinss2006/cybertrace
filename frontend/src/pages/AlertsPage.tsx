import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { alertsApi, rulesApi } from "../api/services";
import { useAsync } from "../hooks/useAsync";
import AlertDetail from "../features/alerts/AlertDetail";
import { Card, EmptyState, ErrorState, PageHeader, SeverityBadge, Spinner, StatusBadge, inputCls } from "../components/ui";
import { STATUS_LABELS, formatDateTime } from "../utils/format";
import type { AlertFilters, AlertStatus, Severity } from "../types";

export default function AlertsPage() {
  const [params, setParams] = useSearchParams();
  const [severity, setSeverity] = useState<Severity | "">("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<AlertStatus | "">("");
  const [date, setDate] = useState("");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<string | number | null>(params.get("open"));

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const filters: AlertFilters = { severity, category, status, date, search: debounced };
  const alerts = useAsync(() => alertsApi.list(filters), [severity, category, status, date, debounced]);
  const rules = useAsync(() => rulesApi.list(), []);
  const categories = Array.from(new Set((rules.data ?? []).map((r) => r.category).filter(Boolean) as string[]));

  function close() {
    setSelected(null);
    if (params.get("open")) {
      params.delete("open");
      setParams(params, { replace: true });
    }
  }

  return (
    <>
      <PageHeader title="Security Alerts" subtitle="Review, triage and annotate detections. Changes are saved to the backend." />

      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              className={inputCls + " pl-9"}
              placeholder="Search alerts…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search alerts"
            />
          </div>
          <select className={inputCls} value={severity} onChange={(e) => setSeverity(e.target.value as Severity | "")} aria-label="Severity">
            <option value="">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select className={inputCls} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Threat category">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as AlertStatus | "")} aria-label="Alert status">
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {alerts.loading && <Spinner label="Loading alerts…" />}
        {alerts.error && <ErrorState message={alerts.error} onRetry={alerts.reload} />}
        {alerts.data && alerts.data.length === 0 && (
          <EmptyState title="No alerts found" description="Try changing the filters, or analyse a log file first." />
        )}
        {alerts.data && alerts.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-ink-600 bg-ink-900 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Source IP</th>
                  <th className="px-4 py-3">Log entry</th>
                  <th className="px-4 py-3">Rule</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-600">
                {alerts.data.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => setSelected(a.id)}
                    className="cursor-pointer hover:bg-ink-700/60"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">#{String(a.id)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-300">{formatDateTime(a.timestamp)}</td>
                    <td className="px-4 py-3 text-slate-100">{a.category}</td>
                    <td className="px-4 py-3">
                      <SeverityBadge severity={a.severity} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{a.source_ip ?? "—"}</td>
                    <td className="max-w-xs truncate px-4 py-3 font-mono text-xs text-slate-400" title={a.log_entry}>
                      {a.log_entry}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{a.rule_name ?? a.rule_id ?? "—"}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selected !== null && <AlertDetail alertId={selected} onClose={close} onChanged={alerts.reload} />}
    </>
  );
}
