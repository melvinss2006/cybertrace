import { useEffect, useState } from "react";
import { rulesApi } from "../../api/services";
import { errorMessage } from "../../api/client";
import { Button, Card, EmptyState, ErrorState, InlineError, SeverityBadge, Spinner, cx, inputCls } from "../../components/ui";
import type { DetectionRule, RuleMatchResult } from "../../types";

function MatchResultView({ text, r }: { text: string; r: RuleMatchResult }) {
  const hasSpan = r.matched && r.span && r.span[1] <= text.length && r.span[1] > r.span[0];
  return (
    <div
      className={cx(
        "rounded border p-3 text-sm",
        r.matched ? "border-emerald-400/40 bg-emerald-400/5" : "border-ink-600 bg-ink-900"
      )}
    >
      <div className="mb-1 flex items-center justify-between">
        <span className="font-medium text-slate-100">{r.rule_name ?? r.rule_id}</span>
        <span className={cx("text-xs font-semibold", r.matched ? "text-emerald-300" : "text-slate-500")}>
          {r.matched ? "MATCH" : "NO MATCH"}
        </span>
      </div>
      <div className="whitespace-pre-wrap break-all font-mono text-xs text-slate-300">
        {hasSpan ? (
          <>
            {text.slice(0, r.span![0])}
            <mark className="rounded bg-emerald-400/30 px-0.5 text-emerald-100">{text.slice(r.span![0], r.span![1])}</mark>
            {text.slice(r.span![1])}
          </>
        ) : (
          text
        )}
      </div>
      {r.explanation && <p className="mt-2 text-xs text-slate-400">{r.explanation}</p>}
    </div>
  );
}

export default function RegexLab({
  rules,
  loading,
  error,
  reload,
  text,
  setText,
  ruleId,
  setRuleId,
  runNonce,
}: {
  rules: DetectionRule[] | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  text: string;
  setText: (t: string) => void;
  ruleId: string;
  setRuleId: (id: string) => void;
  runNonce: number;
}) {
  const [results, setResults] = useState<RuleMatchResult[] | null>(null);
  const [testedText, setTestedText] = useState("");
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  async function runTest(t = text, rid = ruleId) {
    setTesting(true);
    setTestError(null);
    try {
      setResults(await rulesApi.test(t, rid || undefined));
      setTestedText(t);
    } catch (e) {
      setTestError(errorMessage(e));
      setResults(null);
    } finally {
      setTesting(false);
    }
  }

  // Auto-run when an alert opened the lab ("Explain with TOC").
  useEffect(() => {
    if (runNonce > 0 && text) runTest(text, ruleId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runNonce]);

  if (loading) return <Spinner label="Loading detection rules…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!rules || rules.length === 0)
    return <EmptyState title="No detection rules" description="The backend returned no rules (GET /api/v1/rules)." />;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="mb-1 text-sm font-semibold text-slate-100">Test text against the backend rules</h3>
        <p className="mb-3 text-xs text-slate-500">The matching is performed by the backend. Nothing is simulated in the browser.</p>
        <div className="grid gap-3 md:grid-cols-3">
          <textarea
            className={inputCls + " min-h-[80px] font-mono md:col-span-2"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste or type a log line…"
            aria-label="Sample text"
          />
          <div className="space-y-2">
            <select className={inputCls} value={ruleId} onChange={(e) => setRuleId(e.target.value)} aria-label="Rule">
              <option value="">All rules</option>
              {rules.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <Button variant="primary" className="w-full" onClick={() => runTest()} loading={testing} disabled={!text.trim()}>
              Test
            </Button>
          </div>
        </div>
        {testError && (
          <div className="mt-3">
            <InlineError message={testError} />
          </div>
        )}
        {results && (
          <div className="mt-4 grid gap-2 md:grid-cols-2">
            {results.length === 0 && <p className="text-sm text-slate-500">The backend returned no results.</p>}
            {results.map((r) => (
              <MatchResultView key={r.rule_id} text={testedText} r={r} />
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {rules.map((r) => (
          <Card key={r.id} className={cx("p-4", r.id === ruleId && "border-accent/60")}>
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <h4 className="font-medium text-slate-100">{r.name}</h4>
                <div className="mt-0.5 text-xs text-slate-500">
                  {r.category}
                  {r.rule_type ? ` · ${r.rule_type}` : ""}
                  {r.uses_automaton ? " · uses automaton" : ""}
                </div>
              </div>
              {r.severity && <SeverityBadge severity={r.severity} />}
            </div>
            <pre className="overflow-x-auto rounded border border-ink-600 bg-ink p-2 font-mono text-xs text-cyan-200">{r.regex}</pre>
            {r.description && <p className="mt-2 text-sm text-slate-400">{r.description}</p>}
            {r.example && (
              <div className="mt-3">
                <div className="text-xs text-slate-500">Example log input</div>
                <div className="mt-1 break-all rounded bg-ink-900 p-2 font-mono text-xs text-slate-300">{r.example}</div>
                <Button
                  className="mt-2"
                  onClick={() => {
                    setText(r.example!);
                    setRuleId(r.id);
                    runTest(r.example!, r.id);
                  }}
                >
                  Test this example
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
