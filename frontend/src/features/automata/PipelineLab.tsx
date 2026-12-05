import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { rulesApi } from "../../api/services";
import { errorMessage } from "../../api/client";
import { Button, Card, InlineError, cx, inputCls } from "../../components/ui";
import type { DetectionRule, PipelineResult } from "../../types";

const TECHNIQUES = [
  {
    title: "1. Regular expression matching",
    body: "Checks whether the log entry matches a defined suspicious pattern.",
  },
  {
    title: "2. Finite automata",
    body: "Recognises the regular language of one selected DFA. Only some demonstration patterns use it, not every rule.",
  },
  {
    title: "3. Contextual rule-based detection",
    body: "Groups events, for example repeated failed logins from one IP address inside a time window.",
  },
];

export default function PipelineLab({
  rules,
  text,
  setText,
  ruleId,
  setRuleId,
  runNonce,
  fromAlert,
  onShowAutomaton,
}: {
  rules: DetectionRule[] | null;
  text: string;
  setText: (t: string) => void;
  ruleId: string;
  setRuleId: (id: string) => void;
  runNonce: number;
  fromAlert: boolean;
  onShowAutomaton: (patternId: string, input: string, showFullTrace: boolean) => void;
}) {
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function analyse(t = text, rid = ruleId, auto = false) {
    setLoading(true);
    setError(null);
    try {
      const r = await rulesApi.explain(t, rid || undefined);
      setResult(r);
      if (auto && r.uses_automaton && r.automaton_pattern_id) onShowAutomaton(r.automaton_pattern_id, t, true);
    } catch (e) {
      setError(errorMessage(e));
      setResult(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (runNonce > 0 && text) analyse(text, ruleId, fromAlert);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runNonce]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        {TECHNIQUES.map((t) => (
          <Card key={t.title} className="p-4">
            <h4 className="text-sm font-semibold text-slate-100">{t.title}</h4>
            <p className="mt-1 text-xs text-slate-400">{t.body}</p>
          </Card>
        ))}
      </div>

      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-100">Analyse a log entry</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <textarea
            className={inputCls + " min-h-[80px] font-mono md:col-span-2"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste or type a log line…"
            aria-label="Log entry"
          />
          <div className="space-y-2">
            <select className={inputCls} value={ruleId} onChange={(e) => setRuleId(e.target.value)} aria-label="Rule">
              <option value="">Let the backend decide</option>
              {(rules ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <Button variant="primary" className="w-full" onClick={() => analyse()} loading={loading} disabled={!text.trim()}>
              Analyse
            </Button>
          </div>
        </div>
        {error && (
          <div className="mt-3">
            <InlineError message={error} />
          </div>
        )}
      </Card>

      {result && (
        <Card className="p-4">
          <div className="flex flex-wrap items-stretch gap-2">
            {result.stages.map((s, i) => {
              const flaggedHere = result.flagged && result.flagged_by === s.key;
              const tone = !s.applied
                ? "border-dashed border-ink-600 text-slate-500"
                : s.matched
                ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-200"
                : s.matched === false
                ? "border-ink-600 bg-ink-900 text-slate-300"
                : "border-ink-600 bg-ink-700 text-slate-200";
              return (
                <div key={s.key + i} className="flex items-center gap-2">
                  <div className={cx("min-w-[140px] max-w-[220px] rounded border p-3 text-xs", tone, flaggedHere && "ring-2 ring-accent")}>
                    <div className="font-semibold">{s.label}</div>
                    <div className="mt-1 opacity-80">
                      {!s.applied ? "Not applicable" : s.matched === true ? "Matched" : s.matched === false ? "No match" : "Done"}
                    </div>
                    {s.detail && <div className="mt-1 break-words opacity-70">{s.detail}</div>}
                    {flaggedHere && <div className="mt-2 font-semibold text-accent">Flagged at this stage</div>}
                  </div>
                  {i < result.stages.length - 1 && <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" />}
                </div>
              );
            })}
          </div>

          <div
            className={cx(
              "mt-4 rounded border px-3 py-2 text-sm",
              result.flagged ? "border-red-400/40 bg-red-400/10 text-red-200" : "border-ink-600 bg-ink-900 text-slate-300"
            )}
          >
            <div className="font-semibold">
              {result.flagged ? `Flagged as suspicious${result.rule_name ? ` — ${result.rule_name}` : ""}` : "Not flagged"}
            </div>
            {result.explanation && <p className="mt-1 text-xs opacity-90">{result.explanation}</p>}
          </div>

          {result.uses_automaton && result.automaton_pattern_id && (
            <Button className="mt-3" onClick={() => onShowAutomaton(result.automaton_pattern_id!, text, true)}>
              Show the DFA trace for this entry
            </Button>
          )}
        </Card>
      )}
    </div>
  );
}
