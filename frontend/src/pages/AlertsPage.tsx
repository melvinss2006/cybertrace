import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { alertsApi, rulesApi } from "../api/services";
import { useAsync } from "../hooks/useAsync";
import AlertDetail from "../features/alerts/AlertDetail";
import {
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  SeverityBadge,
  Spinner,
  StatusBadge,
  inputCls,
} from "../components/ui";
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
  const categories = Array.from(
    new Set((rules.data ?? []).map((r) => r.category).filter(Boolean) as string[])
  );

  function close() {
    setSelected(null);
    if (params.get("open")) {
      params.delete("open");
      setParams(params, { replace: true });
    }
  }

  return (
    <>
      <PageHeader
        title="Security Alerts"
        subtitle="Review, triage, and annotate detections. Click any row to inspect the full log entry."
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-fg-muted" />
            <input
              className={inputCls + " pl-9"}
              placeholder="Search alerts…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search alerts"
            />
          </div>
          <select
            className={inputCls}
            value={severity}
            onChange={(e) => setSeverity(e.target.value as Severity | "")}
            aria-label="Severity"
          >
            <option value="">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            className={inputCls}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Threat category"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            className={inputCls}
            value={status}
            onChange={(e) => setStatus(e.target.value as AlertStatus | "")}
            aria-label="Alert status"
          >
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input
            type="date"
            className={inputCls}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Date"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {alerts.loading && <Spinner label="Loading alerts…" />}
        {alerts.error && <ErrorState message={alerts.error} onRetry={alerts.reload} />}
        {alerts.data && alerts.data.length === 0 && (
          <EmptyState
            title="No alerts found"
            description="Try changing the filters, or analyse a log file first."
          />
        )}
        {alerts.data && alerts.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <thead className="border-b border-border bg-muted text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                <tr>
                  <th className="w-16 px-4 py-3.5">ID</th>
                  <th className="w-40 px-4 py-3.5">Timestamp</th>
                  <th className="w-32 px-4 py-3.5">Category</th>
                  <th className="w-24 px-4 py-3.5">Severity</th>
                  <th className="w-32 px-4 py-3.5">Source IP</th>
                  <th className="w-64 px-4 py-3.5">Log preview</th>
                  <th className="w-48 px-4 py-3.5">Rule</th>
                  <th className="w-28 px-4 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {alerts.data.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => setSelected(a.id)}
                    className="cursor-pointer transition-colors hover:bg-elevated/60"
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-fg-muted">
                      #{String(a.id)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-fg-secondary">
                      {formatDateTime(a.timestamp)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs font-medium capitalize text-fg">
                      {a.category.replace(/_/g, " ")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <SeverityBadge severity={a.severity} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-fg-secondary">
                      {a.source_ip ?? "—"}
                    </td>
                    <td className="max-w-[16rem] px-4 py-3.5">
                      <div
                        className="truncate font-mono text-xs text-fg-muted"
                        title={a.log_entry}
                      >
                        {a.log_entry}
                      </div>
                    </td>
                    <td className="max-w-[13rem] px-4 py-3.5">
                      <div
                        className="truncate text-xs font-medium text-fg-secondary"
                        title={a.rule_name ?? a.rule_id ?? undefined}
                      >
                        {a.rule_name ?? a.rule_id ?? "—"}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <StatusBadge status={a.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selected !== null && (
        <AlertDetail alertId={selected} onClose={close} onChanged={alerts.reload} />
      )}
    </>
  );
}
