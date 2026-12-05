import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FlaskConical, X } from "lucide-react";
import { alertsApi } from "../../api/services";
import { errorMessage } from "../../api/client";
import { useAsync } from "../../hooks/useAsync";
import { Button, ErrorState, InlineError, SeverityBadge, Spinner, inputCls } from "../../components/ui";
import { STATUS_LABELS, formatDateTime } from "../../utils/format";
import type { AlertStatus } from "../../types";

const STATUSES: AlertStatus[] = ["open", "investigating", "reviewed", "resolved", "false_positive"];

export default function AlertDetail({
  alertId,
  onClose,
  onChanged,
}: {
  alertId: number | string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useAsync(() => alertsApi.get(alertId), [alertId]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function changeStatus(status: AlertStatus) {
    setSaving(true);
    setActionError(null);
    try {
      await alertsApi.setStatus(alertId, status);
      reload();
      onChanged();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function addNote() {
    if (!note.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      await alertsApi.addNote(alertId, note.trim());
      setNote("");
      reload();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative h-full w-full max-w-xl overflow-y-auto border-l border-ink-600 bg-ink-900 p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-50">Alert #{String(alertId)}</h2>
          <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && <Spinner />}
        {error && <ErrorState message={error} onRetry={reload} />}

        {data && (
          <div className="space-y-5 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-slate-500">Severity</dt>
                <dd className="mt-1">
                  <SeverityBadge severity={data.severity} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Category</dt>
                <dd className="mt-1 text-slate-100">{data.category}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Timestamp</dt>
                <dd className="mt-1 text-slate-100">{formatDateTime(data.timestamp)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Source IP</dt>
                <dd className="mt-1 font-mono text-slate-100">{data.source_ip ?? "—"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-xs text-slate-500">Detection rule</dt>
                <dd className="mt-1 text-slate-100">{data.rule_name ?? data.rule_id ?? "—"}</dd>
              </div>
            </dl>

            <div>
              <div className="mb-1 text-xs text-slate-500">
                Original log entry{data.line_number ? ` (line ${data.line_number})` : ""}
              </div>
              <pre className="whitespace-pre-wrap break-all rounded border border-ink-600 bg-ink p-3 font-mono text-xs text-slate-200">
                {data.log_entry}
              </pre>
            </div>

            {data.rule_id && (
              <Button
                variant="primary"
                onClick={() => navigate(`/toc?alert=${data.id}`)}
                className="w-full"
              >
                <FlaskConical className="h-4 w-4" /> Explain with TOC
              </Button>
            )}

            <div>
              <label className="mb-1 block text-xs text-slate-500" htmlFor="status">
                Status
              </label>
              <div className="flex gap-2">
                <select
                  id="status"
                  className={inputCls}
                  value={data.status}
                  disabled={saving}
                  onChange={(e) => changeStatus(e.target.value as AlertStatus)}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
                <Button
                  onClick={() => changeStatus("reviewed")}
                  disabled={saving || data.status === "reviewed"}
                  className="shrink-0"
                >
                  Mark reviewed
                </Button>
              </div>
            </div>

            {actionError && <InlineError message={actionError} />}

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-100">Investigation notes</h3>
              {(data.notes ?? []).length === 0 && <p className="text-xs text-slate-500">No notes yet.</p>}
              <ul className="space-y-2">
                {(data.notes ?? []).map((n) => (
                  <li key={n.id} className="rounded border border-ink-600 bg-ink-800 p-3">
                    <p className="whitespace-pre-wrap text-slate-200">{n.note}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatDateTime(n.created_at)}
                      {n.author ? ` · ${n.author}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
              <textarea
                className={inputCls + " mt-3 min-h-[80px]"}
                placeholder="Add an investigation note…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button className="mt-2" onClick={addNote} loading={saving} disabled={!note.trim()}>
                Add note
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
