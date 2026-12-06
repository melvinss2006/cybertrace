import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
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
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        transition={{ type: "spring", stiffness: 340, damping: 34 }}
        className="relative h-full w-full max-w-xl overflow-y-auto border-l border-border bg-surface p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between border-b border-border pb-3">
          <h2 className="font-display text-xl font-bold text-fg">Alert #{String(alertId)}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-fg-muted transition-colors hover:bg-elevated hover:text-fg"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && <Spinner />}
        {error && <ErrorState message={error} onRetry={reload} />}

        {data && (
          <div className="space-y-5 text-sm">
            <dl className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-muted/60 p-4">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Severity</dt>
                <dd className="mt-1">
                  <SeverityBadge severity={data.severity} />
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Category</dt>
                <dd className="mt-1 font-medium capitalize text-fg">
                  {data.category.replace(/_/g, " ")}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Timestamp</dt>
                <dd className="mt-1 text-xs text-fg-secondary">{formatDateTime(data.timestamp)}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Source IP</dt>
                <dd className="mt-1 font-mono text-xs text-fg">{data.source_ip ?? "—"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Detection rule</dt>
                <dd className="mt-1 font-medium text-fg">{data.rule_name ?? data.rule_id ?? "—"}</dd>
              </div>
            </dl>

            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-fg-muted">
                Original log entry{data.line_number ? ` (line ${data.line_number})` : ""}
              </div>
              <pre className="whitespace-pre-wrap break-all rounded-xl border border-border bg-canvas p-3.5 font-mono text-xs leading-relaxed text-fg">
                {data.log_entry}
              </pre>
            </div>

            {data.rule_id && (
              <Button
                variant="primary"
                onClick={() => navigate(`/toc?alert=${data.id}`)}
                className="w-full"
              >
                <FlaskConical className="h-4 w-4" /> Explain with TOC Automata Lab
              </Button>
            )}

            <div>
              <label
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-fg-muted"
                htmlFor="status"
              >
                Triage status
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

            <div className="border-t border-border pt-4">
              <h3 className="mb-2.5 font-display text-base font-semibold text-fg">Investigation notes</h3>
              {(data.notes ?? []).length === 0 && (
                <p className="text-xs text-fg-muted">No notes yet.</p>
              )}
              <ul className="space-y-2.5">
                {(data.notes ?? []).map((n) => (
                  <li key={n.id} className="rounded-xl border border-border bg-muted/70 p-3.5">
                    <p className="whitespace-pre-wrap text-fg">{n.note}</p>
                    <p className="mt-1.5 text-xs text-fg-muted">
                      {formatDateTime(n.created_at)}
                      {n.author ? ` · ${n.author}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
              <textarea
                className={inputCls + " mt-3 min-h-[84px]"}
                placeholder="Add an investigation note…"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button className="mt-2.5" onClick={addNote} loading={saving} disabled={!note.trim()}>
                Add note
              </Button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
