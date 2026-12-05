import { Fragment, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { logsApi } from "../api/services";
import { useAsync } from "../hooks/useAsync";
import { Button, Card, EmptyState, ErrorState, PageHeader, SeverityBadge, Spinner, inputCls } from "../components/ui";
import type { LogEntry } from "../types";

const PAGE_SIZE = 50;

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Shows the original line unchanged. Highlights come from the backend's match ranges,
 *  or (for plain search) from the search text the user typed. */
function Line({ entry, query }: { entry: LogEntry; query: string }) {
  const raw = entry.raw;
  let ranges: { start: number; end: number; kind: "match" | "query" }[] = [];

  if (entry.matches?.length) {
    ranges = entry.matches
      .filter((m) => m.start >= 0 && m.end <= raw.length && m.end > m.start)
      .map((m) => ({ start: m.start, end: m.end, kind: "match" as const }));
  } else if (query.trim()) {
    const re = new RegExp(escapeRe(query.trim()), "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      ranges.push({ start: m.index, end: m.index + m[0].length, kind: "query" });
      if (m[0].length === 0) re.lastIndex++;
    }
  }
  ranges.sort((a, b) => a.start - b.start);

  const parts: JSX.Element[] = [];
  let pos = 0;
  ranges.forEach((r, i) => {
    if (r.start < pos) return; // skip overlaps
    if (r.start > pos) parts.push(<Fragment key={`t${i}`}>{raw.slice(pos, r.start)}</Fragment>);
    parts.push(
      <mark
        key={`m${i}`}
        className={r.kind === "match" ? "rounded bg-red-500/30 px-0.5 text-red-100" : "rounded bg-accent/30 px-0.5 text-cyan-100"}
      >
        {raw.slice(r.start, r.end)}
      </mark>
    );
    pos = r.end;
  });
  parts.push(<Fragment key="rest">{raw.slice(pos)}</Fragment>);

  return <span className="whitespace-pre-wrap break-all font-mono text-xs text-slate-200">{parts}</span>;
}

export default function LogExplorer() {
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [date, setDate] = useState("");
  const [ip, setIp] = useState("");
  const [level, setLevel] = useState("");
  const [suspicious, setSuspicious] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [debouncedQ, date, ip, level, suspicious]);

  const logs = useAsync(
    () => logsApi.search({ q: debouncedQ, date, ip, level, suspicious, page, page_size: PAGE_SIZE }),
    [debouncedQ, date, ip, level, suspicious, page]
  );

  const items = logs.data?.items ?? [];
  const total = logs.data?.total;
  const hasNext = total !== undefined ? page * PAGE_SIZE < total : items.length === PAGE_SIZE;

  return (
    <>
      <PageHeader title="Log Explorer" subtitle="Search original log lines, exactly as received, with their associated alerts." />

      <Card className="mb-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input className={inputCls + " pl-9"} placeholder="Search log text…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search logs" />
          </div>
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
          <input className={inputCls} placeholder="IP address" value={ip} onChange={(e) => setIp(e.target.value)} aria-label="IP address" />
          <select className={inputCls} value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Log level">
            <option value="">All levels</option>
            {["DEBUG", "INFO", "WARN", "ERROR", "CRITICAL"].map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" checked={suspicious} onChange={(e) => setSuspicious(e.target.checked)} className="accent-cyan-400" />
          Show suspicious entries only
        </label>
      </Card>

      <Card className="overflow-hidden">
        {logs.loading && <Spinner label="Searching logs…" />}
        {logs.error && <ErrorState message={logs.error} onRetry={logs.reload} />}
        {logs.data && items.length === 0 && (
          <EmptyState title="No log entries found" description="Change the filters, or upload and analyse a log file first." />
        )}
        {items.length > 0 && (
          <ul className="divide-y divide-ink-600">
            {items.map((e) => (
              <li key={e.id} className={`flex gap-3 px-4 py-2.5 ${e.suspicious ? "bg-red-500/5" : ""}`}>
                <span className="w-12 shrink-0 select-none text-right font-mono text-xs text-slate-600">{e.line_number}</span>
                <div className="min-w-0 flex-1">
                  <Line entry={e} query={debouncedQ} />
                  {(e.suspicious || (e.alerts && e.alerts.length > 0)) && (
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {e.suspicious && (
                        <span className="rounded border border-red-500/40 bg-red-500/10 px-1.5 text-[11px] text-red-300">suspicious</span>
                      )}
                      {e.alerts?.map((a) => (
                        <Link key={a.id} to={`/alerts?open=${a.id}`} className="flex items-center gap-1 text-xs text-accent hover:underline">
                          <SeverityBadge severity={a.severity} /> alert #{String(a.id)}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {(page > 1 || hasNext) && (
        <div className="mt-4 flex items-center justify-between text-sm text-slate-400">
          <Button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
            Previous
          </Button>
          <span>
            Page {page}
            {total !== undefined ? ` of ${Math.max(1, Math.ceil(total / PAGE_SIZE))}` : ""}
          </span>
          <Button onClick={() => setPage((p) => p + 1)} disabled={!hasNext}>
            Next
          </Button>
        </div>
      )}
    </>
  );
}
