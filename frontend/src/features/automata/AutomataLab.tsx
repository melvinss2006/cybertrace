import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw, StepForward, Wand2 } from "lucide-react";
import { automataApi } from "../../api/services";
import { useAsync } from "../../hooks/useAsync";
import { useSimulation } from "./useSimulation";
import AutomatonGraph from "./AutomatonGraph";
import { Button, Card, EmptyState, ErrorState, InlineError, Spinner, cx, inputCls } from "../../components/ui";
import type { AutomatonDefinition } from "../../types";

export interface AutomatonRequest {
  patternId: string;
  input: string;
  nonce: number;
  showFullTrace: boolean;
}

function TransitionTable({ def, currentState }: { def: AutomatonDefinition; currentState: string | null }) {
  const symbols = useMemo(() => Array.from(new Set(def.transitions.map((t) => t.symbol))), [def]);
  const lookup = useMemo(() => {
    const m = new Map<string, string>();
    def.transitions.forEach((t) => m.set(`${t.from}\u0000${t.symbol}`, t.to));
    return m;
  }, [def]);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left font-mono text-xs">
        <thead className="text-slate-500">
          <tr>
            <th className="px-2 py-1.5">δ</th>
            {symbols.map((s) => (
              <th key={s} className="px-2 py-1.5 text-slate-300">
                {s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-600">
          {def.states.map((st) => (
            <tr key={st.id} className={st.id === currentState ? "bg-accent/10" : ""}>
              <td className="whitespace-nowrap px-2 py-1.5 text-slate-200">
                {st.id === def.initial_state ? "→ " : ""}
                {def.accepting_states.includes(st.id) ? "* " : ""}
                {st.label ?? st.id}
              </td>
              {symbols.map((s) => (
                <td key={s} className="px-2 py-1.5 text-slate-400">
                  {lookup.get(`${st.id}\u0000${s}`) ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-slate-500">→ initial state · * accepting state</p>
    </div>
  );
}

export default function AutomataLab({ request }: { request: AutomatonRequest | null }) {
  const patterns = useAsync(() => automataApi.patterns(), []);
  const [patternId, setPatternId] = useState("");
  const [input, setInput] = useState("");
  const [exampleIdx, setExampleIdx] = useState(0);
  const [onlyTrace, setOnlyTrace] = useState(false);
  const sim = useSimulation();

  const defState = useAsync<AutomatonDefinition | null>(
    () => (patternId ? automataApi.definition(patternId) : Promise.resolve(null)),
    [patternId]
  );

  // Pick the first pattern automatically once the list arrives.
  useEffect(() => {
    if (!patternId && patterns.data && patterns.data.length > 0) setPatternId(patterns.data[0].id);
  }, [patterns.data, patternId]);

  // "Explain with TOC": a request from an alert pre-selects the pattern + input and loads the trace.
  useEffect(() => {
    if (!request) return;
    setPatternId(request.patternId);
    setInput(request.input);
    sim.simulate(request.patternId, request.input).then((r) => {
      if (r && request.showFullTrace) sim.showAll(r);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.nonce]);

  const pattern = patterns.data?.find((p) => p.id === patternId);
  const examples = pattern?.examples ?? [];

  const definition: AutomatonDefinition | null =
    sim.result && sim.result.pattern_id === patternId ? sim.result : defState.data;

  const visited = useMemo(() => {
    const s = new Set<string>();
    for (let i = 0; i <= sim.stepIndex; i++) {
      const t = sim.trace[i];
      if (t) s.add(`${t.from_state}->${t.to_state}`);
    }
    return s;
  }, [sim.stepIndex, sim.trace]);

  const activeTransition = sim.currentStep
    ? { from: sim.currentStep.from_state, to: sim.currentStep.to_state }
    : null;

  const inputChanged = sim.loadedKey !== null && sim.loadedKey !== `${patternId}\u0000${input}`;

  function loadExample() {
    if (examples.length === 0) return;
    const ex = examples[exampleIdx % examples.length];
    setInput(ex.input);
    setExampleIdx((i) => i + 1);
    sim.clear();
  }

  if (patterns.loading) return <Spinner label="Loading automata…" />;
  if (patterns.error) return <ErrorState message={patterns.error} onRetry={patterns.reload} />;
  if (!patterns.data || patterns.data.length === 0)
    return (
      <EmptyState
        title="No automata available"
        description="The backend has not published any automaton patterns yet (GET /api/v1/automata/patterns)."
      />
    );

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-slate-500" htmlFor="pattern">
              Automaton pattern
            </label>
            <select
              id="pattern"
              className={inputCls}
              value={patternId}
              onChange={(e) => {
                setPatternId(e.target.value);
                setExampleIdx(0);
                sim.clear();
              }}
            >
              {patterns.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs text-slate-500" htmlFor="sim-input">
              Input text
            </label>
            <input
              id="sim-input"
              className={inputCls + " font-mono"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a log message…"
            />
          </div>
        </div>
        {pattern?.description && <p className="mt-3 text-sm text-slate-400">{pattern.description}</p>}
        {definition?.input_policy && (
          <p className="mt-1 text-xs text-slate-500">
            <span className="text-slate-400">Input policy:</span> {definition.input_policy}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            onClick={loadExample}
            disabled={examples.length === 0}
            title={examples.length === 0 ? "The backend provided no examples for this pattern" : "Load an example"}
          >
            <Wand2 className="h-4 w-4" /> Load example
          </Button>
          <Button variant="primary" onClick={() => sim.run(patternId, input)} disabled={sim.loading || !patternId}>
            <Play className="h-4 w-4" /> Run
          </Button>
          <Button onClick={() => sim.step(patternId, input)} disabled={sim.loading || !patternId}>
            <StepForward className="h-4 w-4" /> Step
          </Button>
          {sim.playing ? (
            <Button onClick={sim.pause}>
              <Pause className="h-4 w-4" /> Pause
            </Button>
          ) : (
            <Button onClick={sim.resume} disabled={!sim.result || sim.finished || sim.stepIndex < 0}>
              <Play className="h-4 w-4" /> Resume
            </Button>
          )}
          <Button onClick={sim.reset} disabled={!sim.result}>
            <RotateCcw className="h-4 w-4" /> Reset
          </Button>
          <label className="ml-auto flex items-center gap-2 text-xs text-slate-400">
            Speed
            <select
              className={inputCls + " !w-auto !py-1"}
              value={sim.speed}
              onChange={(e) => sim.setSpeed(Number(e.target.value))}
            >
              <option value={1600}>Slow</option>
              <option value={900}>Normal</option>
              <option value={350}>Fast</option>
            </select>
          </label>
        </div>
        {sim.loading && <p className="mt-2 text-xs text-slate-400">Asking the backend to execute the automaton…</p>}
        {sim.error && (
          <div className="mt-3">
            <InlineError message={sim.error} />
          </div>
        )}
        {inputChanged && (
          <p className="mt-2 text-xs text-amber-300">
            The input or pattern changed. Press Run or Step to execute it on the backend.
          </p>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              State diagram {definition?.automaton_type ? `(${definition.automaton_type})` : ""}
            </h3>
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <input type="checkbox" className="accent-cyan-400" checked={onlyTrace} onChange={(e) => setOnlyTrace(e.target.checked)} />
              Only transitions followed
            </label>
          </div>
          {defState.loading && !definition && <Spinner label="Loading automaton definition…" />}
          {defState.error && !definition && <ErrorState message={defState.error} onRetry={defState.reload} />}
          {definition && (
            <AutomatonGraph
              definition={definition}
              currentState={sim.currentState ?? definition.initial_state}
              activeTransition={activeTransition}
              visited={visited}
              accepted={sim.finished && sim.result?.accepted === true}
              onlyTrace={onlyTrace}
            />
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-100">Status</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Current state</dt>
                <dd className="font-mono text-accent">{sim.currentState ?? definition?.initial_state ?? "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Symbol being processed</dt>
                <dd className="font-mono text-slate-100">{sim.currentStep ? `'${sim.currentStep.symbol}'` : "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Step</dt>
                <dd className="text-slate-100">
                  {sim.result ? `${Math.max(0, sim.stepIndex + 1)} / ${sim.trace.length}` : "—"}
                </dd>
              </div>
            </dl>

            {sim.trace.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {sim.trace.map((t, i) => (
                  <span
                    key={i}
                    className={cx(
                      "rounded border px-1.5 py-0.5 font-mono text-xs",
                      i === sim.stepIndex
                        ? "border-accent bg-accent/20 text-cyan-100"
                        : i < sim.stepIndex
                        ? "border-ink-600 bg-ink-700 text-slate-300"
                        : "border-ink-600 text-slate-600"
                    )}
                  >
                    {t.symbol}
                  </span>
                ))}
              </div>
            )}

            {sim.result && sim.finished && (
              <div
                className={cx(
                  "mt-4 rounded border px-3 py-2 text-sm font-semibold",
                  sim.result.accepted
                    ? "border-emerald-400/50 bg-emerald-400/10 text-emerald-300"
                    : "border-red-400/50 bg-red-400/10 text-red-300"
                )}
              >
                {sim.result.accepted ? "ACCEPTED" : "REJECTED"}
                <span className="ml-2 font-mono text-xs font-normal opacity-80">final state: {sim.result.final_state}</span>
                <p className="mt-1 text-[11px] font-normal opacity-70">Result computed by the backend.</p>
              </div>
            )}
          </Card>

          {definition && (
            <Card className="p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-100">Transition table</h3>
              <TransitionTable def={definition} currentState={sim.currentState} />
            </Card>
          )}
        </div>
      </div>

      <Card className="p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-100">Transition history</h3>
        {sim.stepIndex < 0 ? (
          <p className="text-sm text-slate-500">Press Run or Step to begin. Each transition appears here.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-2 py-1.5">#</th>
                  <th className="px-2 py-1.5">Symbol</th>
                  <th className="px-2 py-1.5">Transition</th>
                  <th className="px-2 py-1.5">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-600">
                {sim.trace.slice(0, sim.stepIndex + 1).map((t, i) => (
                  <tr key={i} className={i === sim.stepIndex ? "bg-accent/10" : ""}>
                    <td className="px-2 py-1.5 text-slate-500">{t.step ?? i + 1}</td>
                    <td className="px-2 py-1.5 font-mono text-slate-100">'{t.symbol}'</td>
                    <td className="px-2 py-1.5 font-mono text-slate-300">
                      {t.from_state} → {t.to_state}
                    </td>
                    <td className="px-2 py-1.5 text-slate-400">
                      {t.explanation ?? `Read '${t.symbol}' in state ${t.from_state}; moved to ${t.to_state}.`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
