import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { File as FileIcon, UploadCloud, X } from "lucide-react";
import { analysesApi, uploadsApi } from "../api/services";
import { errorMessage } from "../api/client";
import { Button, Card, InlineError, PageHeader, ProgressBar, SeverityBadge, cx } from "../components/ui";
import { formatBytes, formatNumber } from "../utils/format";
import type { Analysis, Severity } from "../types";

const ALLOWED = [".txt", ".log", ".csv"];
const MAX_MB = 50;

type Phase = "ready" | "uploading" | "analysing" | "done" | "error";
interface Item {
  key: string;
  file: File;
  phase: Phase;
  uploadPct: number;
  analysis?: Analysis;
  error?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function validate(file: File): string | null {
  const name = file.name.toLowerCase();
  if (!ALLOWED.some((ext) => name.endsWith(ext)))
    return `${file.name}: unsupported type. Allowed: ${ALLOWED.join(", ")}`;
  if (file.size === 0) return `${file.name}: the file is empty.`;
  if (file.size > MAX_MB * 1024 * 1024) return `${file.name}: larger than ${MAX_MB} MB.`;
  return null;
}

export default function UploadPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const patch = (key: string, p: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...p } : i)));

  function addFiles(list: FileList | File[]) {
    const accepted: Item[] = [];
    const bad: string[] = [];
    Array.from(list).forEach((f) => {
      const err = validate(f);
      if (err) bad.push(err);
      else
        accepted.push({
          key: `${f.name}-${f.size}-${f.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
          file: f,
          phase: "ready",
          uploadPct: 0,
        });
    });
    setRejected(bad);
    if (accepted.length) setItems((prev) => [...prev, ...accepted]);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  }

  async function processItem(item: Item) {
    try {
      patch(item.key, { phase: "uploading", uploadPct: 0, error: undefined });
      const up = await uploadsApi.upload(item.file, (pct) => patch(item.key, { uploadPct: pct }));
      patch(item.key, { phase: "analysing" });
      let a = await analysesApi.start(up.id);
      patch(item.key, { analysis: a });
      while (a.status === "queued" || a.status === "processing") {
        await sleep(1500);
        if (!mounted.current) return;
        a = await analysesApi.get(a.id);
        patch(item.key, { analysis: a });
      }
      if (a.status === "failed")
        patch(item.key, { phase: "error", error: a.error ?? "Analysis failed." });
      else patch(item.key, { phase: "done" });
    } catch (e) {
      patch(item.key, { phase: "error", error: errorMessage(e) });
    }
  }

  async function startAnalysis() {
    setBusy(true);
    const todo = items.filter((i) => i.phase === "ready" || i.phase === "error");
    for (const item of todo) {
      if (!mounted.current) break;
      await processItem(item);
    }
    if (mounted.current) setBusy(false);
  }

  const pending = items.some((i) => i.phase === "ready" || i.phase === "error");

  return (
    <>
      <PageHeader
        title="Upload & Analyse"
        subtitle="Upload TXT, LOG, or CSV files. Detection runs deterministically on the backend."
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        className={cx(
          "cursor-pointer rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors",
          dragging
            ? "border-accent bg-accent-tint"
            : "border-border bg-surface hover:border-accent/60 hover:bg-elevated/40"
        )}
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-tint text-accent">
          <UploadCloud className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium text-fg">Drag and drop log files here, or click to browse</p>
        <p className="mt-1 text-xs text-fg-muted">
          Supported: {ALLOWED.join(", ")} · up to {MAX_MB} MB each
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ALLOWED.join(",")}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {rejected.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {rejected.map((r) => (
            <InlineError key={r} message={r} />
          ))}
        </div>
      )}

      {items.length > 0 && (
        <div className="mt-6 space-y-3">
          {items.map((item) => {
            const a = item.analysis;
            const progress =
              typeof a?.progress === "number"
                ? a.progress
                : a?.total_entries && typeof a.processed_entries === "number"
                ? Math.round((a.processed_entries / a.total_entries) * 100)
                : null;
            return (
              <Card key={item.key} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <FileIcon className="h-5 w-5 shrink-0 text-accent" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-fg">{item.file.name}</div>
                      <div className="text-xs text-fg-muted">{formatBytes(item.file.size)}</div>
                    </div>
                  </div>
                  {(item.phase === "ready" || item.phase === "error") && (
                    <button
                      aria-label={`Remove ${item.file.name}`}
                      onClick={() => setItems((p) => p.filter((i) => i.key !== item.key))}
                      className="rounded p-1 text-fg-muted transition-colors hover:bg-elevated hover:text-rose-500"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {item.phase === "uploading" && (
                  <div className="mt-3">
                    <div className="mb-1 text-xs text-fg-muted">Uploading… {item.uploadPct}%</div>
                    <ProgressBar value={item.uploadPct} />
                  </div>
                )}
                {item.phase === "analysing" && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs text-fg-muted">
                      <span className="capitalize">Backend status: {a?.status ?? "starting"}</span>
                      <span>
                        {progress !== null ? `${progress}%` : ""}
                        {a?.processed_entries != null && a?.total_entries != null
                          ? ` · ${formatNumber(a.processed_entries)} / ${formatNumber(a.total_entries)} entries`
                          : ""}
                      </span>
                    </div>
                    <ProgressBar value={progress} />
                  </div>
                )}
                {item.phase === "error" && item.error && (
                  <div className="mt-3">
                    <InlineError message={item.error} />
                  </div>
                )}
                {item.phase === "done" && a && (
                  <div className="mt-3 rounded-xl border border-border bg-muted/70 p-3.5 text-sm">
                    <div className="mb-2.5 font-semibold text-emerald-600 dark:text-emerald-300">
                      Analysis complete
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div>
                        <div className="text-xs text-fg-muted">Entries processed</div>
                        <div className="font-mono font-semibold text-fg">
                          {formatNumber(a.total_entries)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-fg-muted">Suspicious entries</div>
                        <div className="font-mono font-semibold text-fg">
                          {formatNumber(a.suspicious_count)}
                        </div>
                      </div>
                      <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1">
                        {(["critical", "high", "medium", "low"] as Severity[]).map((s) =>
                          a.severity_counts?.[s] ? (
                            <span key={s} className="flex items-center gap-1 text-xs text-fg-secondary">
                              <SeverityBadge severity={s} /> {a.severity_counts[s]}
                            </span>
                          ) : null
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex gap-4 text-xs font-semibold">
                      <Link to="/alerts" className="text-accent hover:underline">
                        View alerts
                      </Link>
                      <Link to="/reports" className="text-accent hover:underline">
                        Download report
                      </Link>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}

          <div className="flex gap-3">
            <Button variant="primary" onClick={startAnalysis} loading={busy} disabled={!pending}>
              Start analysis
            </Button>
            <Button
              onClick={() =>
                setItems((p) => p.filter((i) => i.phase === "uploading" || i.phase === "analysing"))
              }
              disabled={busy}
            >
              Clear list
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
