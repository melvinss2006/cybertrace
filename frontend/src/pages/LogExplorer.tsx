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
    if (r.start < pos) return;
    if (r.start > pos) parts.push(<Fragment key={`t${i}`}>{raw.slice(pos, r.start)}</Fragment>);
    parts.push(
      <mark
        key={`m${i}`}
        className={
          r.kind === "match"
            ? "rounded bg-rose-500/25 px-0.5 text-rose-700 dark:text-rose-100"
            : "rounded bg-accent-tint px-0.5 text-accent"
        }
      >
        {raw.slice(r.start, r.end)}
      </mark>
    );
    pos = r.end;
  });
  parts.push(<Fragment key="rest">{raw.slice(pos)}</Fragment>);

  return <span className="whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-fg">{parts}</span>;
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
      <PageHeader
        title="Log Explorer"
        subtitle="Search original log lines, preserved verbatim from uploads, with linked alerts."
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-fg-muted" />
            <input
              className={inputCls + " pl-9"}
              placeholder="Search log text…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search logs"
            />
          </div>
          <input
            type="date"
            className={inputCls}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Date"
          />
          <input
            className={inputCls}
            placeholder="IP address"
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            aria-label="IP address"
          />
          <select
            className={inputCls}
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            aria-label="Log level"
          >
            <option value="">All levels</option>
            {["DEBUG", "INFO", "WARN", "ERROR", "CRITICAL"].map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-fg-secondary">
          <input
            type="checkbox"
            checked={suspicious}
            onChange={(e) => setSuspicious(e.target.checked)}
            className="accent-violet-500"
          />
          Show suspicious entries only
        </label>
      </Card>

      <Card className="overflow-hidden">
        {logs.loading && <Spinner label="Searching logs…" />}
        {logs.error && <ErrorState message={logs.error} onRetry={logs.reload} />}
        {logs.data && items.length === 0 && (
          <EmptyState
            title="No log entries found"
            description="Change the filters, or upload and analyse a log file first."
          />
        )}
        {items.length > 0 && (
          <ul className="divide-y divide-border/70">
            {items.map((e) => (
              <li
                key={e.id}
                className={`flex gap-3 px-4 py-3 ${e.suspicious ? "bg-rose-500/5" : ""}`}
              >
                <span className="w-10 shrink-0 select-none text-right font-mono text-xs text-fg-muted">
                  {e.line_number}
                </span>
                <div className="min-w-0 flex-1">
                  <Line entry={e} query={debouncedQ} />
                  {(e.suspicious || (e.alerts && e.alerts.length > 0)) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {e.suspicious && (
                        <span className="rounded-full border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-600 dark:text-rose-300">
                          suspicious
                        </span>
                      )}
                      {e.alerts?.map((a) => (
                        <Link
                          key={a.id}
                          to={`/alerts?open=${a.id}`}
                          className="flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                        >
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
        <div className="mt-4 flex items-center justify-between text-sm text-fg-muted">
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
