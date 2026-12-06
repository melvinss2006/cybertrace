import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { alertsApi } from "../api/services";
import { useAsync } from "../hooks/useAsync";
import AutomataLab, { type AutomatonRequest } from "../features/automata/AutomataLab";
import PipelineFlowAnimation from "../features/automata/PipelineFlowAnimation";
import { InlineError, PageHeader } from "../components/ui";

function mapRuleToPatternId(ruleId?: string | null): string {
  switch (ruleId) {
    case "RULE-SUSPICIOUS-URL":
      return "suspicious-url-demo";
    case "RULE-SQL-INJECTION":
      return "sqli-or-nfa-demo";
    case "RULE-FAILED-LOGIN":
    default:
      return "failed-login-demo";
  }
}

export default function TocLab() {
  const [params] = useSearchParams();
  const alertId = params.get("alert");

  const [automatonRequest, setAutomatonRequest] = useState<AutomatonRequest | null>(null);
  const alert = useAsync(
    () => (alertId ? alertsApi.get(alertId) : Promise.resolve(null)),
    [alertId]
  );

  // "Explain with TOC": load the real alert line into the DFA simulator automatically
  useEffect(() => {
    const a = alert.data;
    if (!a) return;
    setAutomatonRequest({
      patternId: mapRuleToPatternId(a.rule_id),
      input: a.log_entry,
      showFullTrace: true,
      nonce: Date.now(),
    });
  }, [alert.data]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="TOC Automata Lab"
        subtitle="Visualise CyberTrace's end-to-end analysis pipeline and step through deterministic finite automata."
      />

      {alertId && (
        <div className="rounded-xl border border-accent/40 bg-accent-tint px-4 py-3 text-sm text-fg">
          Explaining alert <span className="font-mono font-semibold">#{alertId}</span> — log entry loaded directly from the backend into the simulator below.
        </div>
      )}
      {alert.error && (
        <InlineError message={`Could not load alert #${alertId}: ${alert.error}`} />
      )}

      <PipelineFlowAnimation />
      <AutomataLab request={automatonRequest} />
    </div>
  );
}
