import { useEffect, useRef, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { File as FileIcon, UploadCloud, X } from "lucide-react";
import { analysesApi, uploadsApi } from "../api/services";
import { errorMessage } from "../api/client";
import { Button, Card, InlineError, PageHeader, ProgressBar, SeverityBadge } from "../components/ui";
import { formatBytes, formatNumber } from "../utils/format";
import type { Analysis, Severity } from "../types";

const ALLOWED = [".txt", ".log", ".csv"];
const MAX_MB = 50; // UI guard only. Confirm the real limit with Person 1.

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
      // Real status polling: we ask the backend until it reports a final status.
      while (a.status === "queued" || a.status === "processing") {
        await sleep(1500);
        if (!mounted.current) return;
        a = await analysesApi.get(a.id);
        patch(item.key, { analysis: a });
      }
      if (a.status === "failed") patch(item.key, { phase: "error", error: a.error ?? "Analysis failed." });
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
        subtitle="Upload TXT, LOG or CSV files. Analysis runs on the backend and progress is reported live."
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
        className={`cursor-pointer rounded-md border-2 border-dashed px-6 py-12 text-center transition-colors ${
          dragging ? "border-accent bg-accent/5" : "border-ink-600 bg-ink-800 hover:border-accent/50"
        }`}
      >
        <UploadCloud className="mx-auto mb-3 h-10 w-10 text-accent" />
        <p className="text-sm text-slate-100">Drag and drop log files here, or click to browse</p>
        <p className="mt-1 text-xs text-slate-500">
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
        <div className="mt-3 space-y-1">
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
                    <FileIcon className="h-5 w-5 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <div className="truncate text-sm text-slate-100">{item.file.name}</div>
                      <div className="text-xs text-slate-500">{formatBytes(item.file.size)}</div>
                    </div>
                  </div>
                  {(item.phase === "ready" || item.phase === "error") && (
                    <button
                      aria-label={`Remove ${item.file.name}`}
                      onClick={() => setItems((p) => p.filter((i) => i.key !== item.key))}
                      className="text-slate-500 hover:text-red-300"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {item.phase === "uploading" && (
                  <div className="mt-3">
                    <div className="mb-1 text-xs text-slate-400">Uploading… {item.uploadPct}%</div>
                    <ProgressBar value={item.uploadPct} />
                  </div>
                )}
                {item.phase === "analysing" && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs text-slate-400">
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
                  <div className="mt-3 rounded border border-ink-600 bg-ink-900 p-3 text-sm">
                    <div className="mb-2 font-medium text-emerald-300">Analysis complete</div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div>
                        <div className="text-xs text-slate-500">Entries processed</div>
                        <div className="text-slate-100">{formatNumber(a.total_entries)}</div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Suspicious entries</div>
                        <div className="text-slate-100">{formatNumber(a.suspicious_count)}</div>
                      </div>
                      <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1">
                        {(["critical", "high", "medium", "low"] as Severity[]).map((s) =>
                          a.severity_counts?.[s] ? (
                            <span key={s} className="flex items-center gap-1 text-xs">
                              <SeverityBadge severity={s} /> {a.severity_counts[s]}
                            </span>
                          ) : null
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex gap-3 text-xs">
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
              onClick={() => setItems((p) => p.filter((i) => i.phase === "uploading" || i.phase === "analysing"))}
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
