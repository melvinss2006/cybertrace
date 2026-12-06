import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Pause, Play, RotateCcw, StepForward, X, XCircle } from "lucide-react";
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

function TransitionTable({
  def,
  currentState,
}: {
  def: AutomatonDefinition;
  currentState: string | null;
}) {
  const symbols = useMemo(() => Array.from(new Set(def.transitions.map((t) => t.symbol))), [def]);
  const lookup = useMemo(() => {
    const m = new Map<string, string>();
    def.transitions.forEach((t) => m.set(`${t.from}\u0000${t.symbol}`, t.to));
    return m;
  }, [def]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left font-mono text-xs">
        <thead className="border-b border-border text-fg-muted">
          <tr>
            <th className="px-2.5 py-2">δ</th>
            {symbols.map((s) => (
              <th key={s} className="whitespace-nowrap px-2.5 py-2 text-fg-secondary">
                {s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {def.states.map((st) => (
            <tr key={st.id} className={st.id === currentState ? "bg-accent-tint" : ""}>
              <td className="whitespace-nowrap px-2.5 py-2 font-medium text-fg">
                {st.id === def.initial_state ? "→ " : ""}
                {def.accepting_states.includes(st.id) ? "* " : ""}
                {st.id}
              </td>
              {symbols.map((s) => (
                <td key={s} className="px-2.5 py-2 text-fg-muted">
                  {lookup.get(`${st.id}\u0000${s}`) ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2.5 text-[11px] text-fg-muted">→ initial state · * accepting state</p>
    </div>
  );
}

export default function AutomataLab({ request }: { request: AutomatonRequest | null }) {
  const patterns = useAsync(() => automataApi.patterns(), []);
  const [patternId, setPatternId] = useState("");
  const [input, setInput] = useState("");
  const [onlyTrace, setOnlyTrace] = useState(false);
  const [showFallback, setShowFallback] = useState(false);
  const sim = useSimulation();

  const defState = useAsync<AutomatonDefinition | null>(
    () => (patternId ? automataApi.definition(patternId) : Promise.resolve(null)),
    [patternId]
  );

  // Pick the first pattern automatically once the list arrives
  useEffect(() => {
    if (!patternId && patterns.data && patterns.data.length > 0) {
      setPatternId(patterns.data[0].id);
      if (!input) setInput("failed login");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patterns.data, patternId]);

  // "Explain with TOC" from an alert pre-selects pattern + input and loads backend trace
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

  const inputChanged =
    sim.loadedKey !== null && sim.loadedKey !== `${patternId}\u0000${input}`;

  if (patterns.loading) return <Spinner label="Loading finite automata…" />;
  if (patterns.error) return <ErrorState message={patterns.error} onRetry={patterns.reload} />;
  if (!patterns.data || patterns.data.length === 0)
    return (
      <EmptyState
        title="No automata available"
        description="The backend has not published any automaton patterns yet (GET /api/v1/automata/patterns)."
      />
    );

  return (
    <div className="space-y-5">
      {/* Sample String Tester & Simulation Controls */}
      <Card className="p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-fg">
              Finite Automaton (DFA) Simulator
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              Select a CyberTrace pattern, test preset or custom log strings, and step through backend-computed state transitions.
            </p>
          </div>
          {definition?.automaton_type && (
            <span className="rounded-full border border-accent/40 bg-accent-tint px-3 py-1 font-mono text-xs font-semibold text-accent">
              {definition.automaton_type}
            </span>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-fg-muted"
              htmlFor="pattern"
            >
              Automaton pattern
            </label>
            <select
              id="pattern"
              className={inputCls}
              value={patternId}
              onChange={(e) => {
                setPatternId(e.target.value);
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
            <label
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-fg-muted"
              htmlFor="sim-input"
            >
              Your input string (type anything &amp; press Enter or Auto-Play)
            </label>
            <div className="relative">
              <input
                id="sim-input"
                className={inputCls + " pr-9 font-mono"}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !sim.loading && patternId) {
                    e.preventDefault();
                    sim.run(patternId, input);
                  }
                }}
                placeholder="Type any string, e.g. failed login, hello world, ../secret…"
              />
              {input.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setInput("");
                    sim.clear();
                  }}
                  aria-label="Clear input string"
                  title="Clear input string"
                  className="absolute inset-y-0 right-0 px-2.5 text-fg-muted transition-colors hover:text-fg"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Preset quick-test buttons */}
        {examples.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
              Quick tests:
            </span>
            {examples.map((ex, i) => {
              const isNonMatch = (ex.label ?? "").toLowerCase().includes("non-match");
              return (
                <button
                  key={`${ex.label}-${i}`}
                  type="button"
                  onClick={() => {
                    setInput(ex.input);
                    sim.run(patternId, ex.input);
                  }}
                  className={cx(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    input === ex.input
                      ? "border-accent bg-accent-tint text-accent"
                      : "border-border bg-muted text-fg-secondary hover:border-accent/40 hover:text-fg"
                  )}
                  title={ex.input || "(empty string)"}
                >
                  {isNonMatch ? "Normal: " : "Suspicious: "}
                  <span className="font-mono">
                    {ex.input ? (ex.input.length > 26 ? ex.input.slice(0, 26) + "…" : ex.input) : '""'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {pattern?.description && (
          <p className="mt-3 text-sm text-fg-secondary">{pattern.description}</p>
        )}

        {/* Controls */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-border/70 pt-4">
          <Button
            variant="primary"
            onClick={() => sim.run(patternId, input)}
            disabled={sim.loading || !patternId}
          >
            <Play className="h-4 w-4" /> Auto-Play
          </Button>
          <Button
            onClick={() => sim.step(patternId, input)}
            disabled={sim.loading || !patternId}
          >
            <StepForward className="h-4 w-4" /> Step Forward
          </Button>
          {sim.playing ? (
            <Button onClick={sim.pause}>
              <Pause className="h-4 w-4" /> Pause
            </Button>
          ) : (
            <Button
              onClick={sim.resume}
              disabled={!sim.result || sim.finished || sim.stepIndex < 0}
            >
              <Play className="h-4 w-4" /> Resume
            </Button>
          )}
          <Button onClick={sim.reset} disabled={!sim.result}>
            <RotateCcw className="h-4 w-4" /> Reset
          </Button>

          <label className="ml-auto flex items-center gap-2 text-xs text-fg-muted">
            Speed
            <select
              className={inputCls + " !w-auto !py-1.5"}
              value={sim.speed}
              onChange={(e) => sim.setSpeed(Number(e.target.value))}
            >
              <option value={1000}>Slow</option>
              <option value={450}>Normal</option>
              <option value={180}>Fast</option>
            </select>
          </label>
        </div>

        {sim.loading && (
          <p className="mt-2.5 text-xs text-fg-muted">
            Running deterministic simulation on backend…
          </p>
        )}
        {sim.error && (
          <div className="mt-3">
            <InlineError message={sim.error} />
          </div>
        )}
        {inputChanged && (
          <p className="mt-2.5 text-xs font-medium text-amber-600 dark:text-amber-300">
            Input changed — press Auto-Play or Step Forward to execute on the backend.
          </p>
        )}
      </Card>

      {/* Spacious Full-Width State Diagram + Live Execution Readout */}
      <Card className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-fg">
              State Diagram
            </h3>
            <p className="text-xs text-fg-muted">
              Entry arrow marks the initial state · Double ring marks the accepting state · Drag nodes or use +/- controls to zoom.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-fg-muted">
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                className="accent-violet-500"
                checked={showFallback}
                onChange={(e) => setShowFallback(e.target.checked)}
              />
              Show reset edges
            </label>
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                className="accent-violet-500"
                checked={onlyTrace}
                onChange={(e) => setOnlyTrace(e.target.checked)}
              />
              Only traversed path
            </label>
          </div>
        </div>

        {defState.loading && !definition && <Spinner label="Loading state diagram…" />}
        {defState.error && !definition && (
          <ErrorState message={defState.error} onRetry={defState.reload} />
        )}
        {definition && (
          <AutomatonGraph
            definition={definition}
            currentState={sim.currentState ?? definition.initial_state}
            activeTransition={activeTransition}
            visited={visited}
            accepted={sim.finished && sim.result?.accepted === true}
            onlyTrace={onlyTrace}
            showFallbackEdges={showFallback}
          />
        )}

        {/* Compact horizontal execution readout & character tape below diagram */}
        <div className="mt-4 grid gap-4 border-t border-border/70 pt-4 lg:grid-cols-3">
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-muted/60 px-4 py-3 text-xs">
            <div>
              <span className="text-fg-muted">Active state: </span>
              <span className="font-mono text-sm font-bold text-accent">
                {sim.currentState ?? definition?.initial_state ?? "—"}
              </span>
            </div>
            <div>
              <span className="text-fg-muted">Symbol: </span>
              <span className="font-mono text-sm font-semibold text-fg">
                {sim.currentStep ? `'${sim.currentStep.symbol}'` : "—"}
              </span>
            </div>
            <div>
              <span className="text-fg-muted">Step: </span>
              <span className="font-mono text-sm text-fg-secondary">
                {sim.result ? `${Math.max(0, sim.stepIndex + 1)} / ${sim.trace.length}` : "—"}
              </span>
            </div>
            {sim.playing && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-tint px-2 py-0.5 font-medium text-accent">
                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-accent" />
                Auto-playing
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-muted/40 px-4 py-3 lg:col-span-2">
            {sim.trace.length === 0 ? (
              <span className="text-xs text-fg-muted">
                Input tape appears here once you press Auto-Play or Step Forward.
              </span>
            ) : (
              sim.trace.map((t, i) => (
                <span
                  key={i}
                  className={cx(
                    "rounded border px-2 py-0.5 font-mono text-xs transition-colors",
                    i === sim.stepIndex
                      ? "border-accent bg-accent text-accent-contrast font-bold"
                      : i < sim.stepIndex
                      ? "border-accent/40 bg-accent-tint text-fg"
                      : "border-border bg-surface text-fg-muted"
                  )}
                >
                  {t.symbol === " " ? "␣" : t.symbol}
                </span>
              ))
            )}
          </div>
        </div>

        {sim.result && sim.finished && (
          <div
            className={cx(
              "mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3",
              sim.result.accepted
                ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-200"
                : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200"
            )}
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              {sim.result.accepted ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              {sim.result.accepted
                ? "ACCEPTED — Pattern Matched"
                : "REJECTED — Normal Input"}
            </div>
            <span className="font-mono text-xs opacity-85">
              Final state: {sim.result.final_state} (computed by backend)
            </span>
          </div>
        )}
      </Card>

      {/* Transition Table & Step History */}
      <div className="grid gap-5 lg:grid-cols-2">
        {definition && (
          <Card className="p-5">
            <h3 className="mb-3 font-display text-base font-semibold text-fg">
              Transition Table
            </h3>
            <TransitionTable def={definition} currentState={sim.currentState} />
          </Card>
        )}

        <Card className="p-5">
          <h3 className="mb-3 font-display text-base font-semibold text-fg">
            Step-by-Step Trace
          </h3>
          {sim.stepIndex < 0 ? (
            <p className="text-sm text-fg-muted">
              Press Auto-Play or Step Forward to observe each state transition returned by the backend.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 border-b border-border bg-surface text-fg-muted">
                  <tr>
                    <th className="px-2.5 py-2">#</th>
                    <th className="px-2.5 py-2">Symbol</th>
                    <th className="px-2.5 py-2">Transition</th>
                    <th className="px-2.5 py-2">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {sim.trace.slice(0, sim.stepIndex + 1).map((t, i) => (
                    <tr key={i} className={i === sim.stepIndex ? "bg-accent-tint" : ""}>
                      <td className="px-2.5 py-2 font-mono text-fg-muted">{t.step ?? i + 1}</td>
                      <td className="px-2.5 py-2 font-mono font-semibold text-fg">'{t.symbol}'</td>
                      <td className="whitespace-nowrap px-2.5 py-2 font-mono text-accent">
                        {t.from_state} → {t.to_state}
                      </td>
                      <td className="px-2.5 py-2 text-fg-secondary">
                        {t.explanation ??
                          `Read '${t.symbol}' in ${t.from_state}; moved to ${t.to_state}.`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
