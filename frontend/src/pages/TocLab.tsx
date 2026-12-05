import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { alertsApi, rulesApi } from "../api/services";
import { useAsync } from "../hooks/useAsync";
import AutomataLab, { type AutomatonRequest } from "../features/automata/AutomataLab";
import RegexLab from "../features/automata/RegexLab";
import PipelineLab from "../features/automata/PipelineLab";
import { InlineError, PageHeader, cx } from "../components/ui";

type Tab = "regex" | "automata" | "pipeline";
const TABS: { id: Tab; label: string }[] = [
  { id: "regex", label: "1 · Regular expressions" },
  { id: "automata", label: "2 · Finite automata" },
  { id: "pipeline", label: "3 · Pattern matching pipeline" },
];

export default function TocLab() {
  const [params] = useSearchParams();
  const alertId = params.get("alert");

  const [tab, setTab] = useState<Tab>(alertId ? "pipeline" : "regex");
  const [text, setText] = useState("");
  const [ruleId, setRuleId] = useState("");
  const [runNonce, setRunNonce] = useState(0);
  const [automatonRequest, setAutomatonRequest] = useState<AutomatonRequest | null>(null);

  const rules = useAsync(() => rulesApi.list(), []);
  const alert = useAsync(() => (alertId ? alertsApi.get(alertId) : Promise.resolve(null)), [alertId]);

  // "Explain with TOC": prefill the real log entry + rule from the alert, then run the explanation.
  useEffect(() => {
    const a = alert.data;
    if (!a) return;
    setText(a.log_entry);
    setRuleId(a.rule_id ?? "");
    setTab("pipeline");
    setRunNonce((n) => n + 1);
  }, [alert.data]);

  function showAutomaton(patternId: string, input: string, showFullTrace: boolean) {
    setAutomatonRequest({ patternId, input, showFullTrace, nonce: Date.now() });
    if (!alertId) setTab("automata");
  }

  return (
    <>
      <PageHeader
        title="TOC Automata Lab"
        subtitle="See how CyberTrace uses regular expressions, finite automata and contextual rules to flag log entries."
      />

      {alertId && (
        <div className="mb-4 rounded border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-cyan-100">
          Explaining alert #{alertId}. The log entry and rule were loaded from the backend.
        </div>
      )}
      {alert.error && (
        <div className="mb-4">
          <InlineError message={`Could not load alert #${alertId}: ${alert.error}`} />
        </div>
      )}

      <div role="tablist" className="mb-5 flex flex-wrap gap-1 border-b border-ink-600">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cx(
              "-mb-px border-b-2 px-4 py-2 text-sm transition-colors",
              tab === t.id ? "border-accent text-accent" : "border-transparent text-slate-400 hover:text-slate-100"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Keep all tabs mounted so the simulation state is not lost when switching. */}
      <div className={tab === "regex" ? "" : "hidden"}>
        <RegexLab
          rules={rules.data}
          loading={rules.loading}
          error={rules.error}
          reload={rules.reload}
          text={text}
          setText={setText}
          ruleId={ruleId}
          setRuleId={setRuleId}
          runNonce={runNonce}
        />
      </div>
      <div className={tab === "automata" ? "" : "hidden"}>
        <AutomataLab request={automatonRequest} />
      </div>
      <div className={tab === "pipeline" ? "" : "hidden"}>
        <PipelineLab
          rules={rules.data}
          text={text}
          setText={setText}
          ruleId={ruleId}
          setRuleId={setRuleId}
          runNonce={runNonce}
          fromAlert={!!alertId}
          onShowAutomaton={showAutomaton}
        />
      </div>
    </>
  );
}
