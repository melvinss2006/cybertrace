import { useCallback, useEffect, useState } from "react";
import { automataApi } from "../../api/services";
import { errorMessage } from "../../api/client";
import type { SimulationResult, TraceStep } from "../../types";

const keyOf = (patternId: string, input: string) => `${patternId}\u0000${input}`;

/**
 * Replays the execution trace returned by the BACKEND.
 * The frontend never computes transitions or acceptance itself.
 * stepIndex = -1 means "before the first symbol" (initial state).
 */
export function useSimulation() {
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(450);

  const trace: TraceStep[] = result?.execution_trace ?? [];
  const last = trace.length - 1;
  const finished = result !== null && stepIndex >= last;

  // Visual replay timer: paces display of steps returned by the backend
  useEffect(() => {
    if (!playing || !result) return;
    if (stepIndex >= last) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIndex((i) => Math.min(i + 1, last));
    }, speed);
    return () => window.clearTimeout(timer);
  }, [playing, stepIndex, result, last, speed]);

  const simulate = useCallback(async (patternId: string, input: string) => {
    setLoading(true);
    setError(null);
    setPlaying(false);
    try {
      const r = await automataApi.simulate(patternId, input);
      setResult(r);
      setLoadedKey(keyOf(patternId, input));
      setStepIndex(-1);
      return r;
    } catch (e) {
      setError(errorMessage(e));
      setResult(null);
      setLoadedKey(null);
      setStepIndex(-1);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const ensure = async (patternId: string, input: string) => {
    if (result && loadedKey === keyOf(patternId, input)) return result;
    return simulate(patternId, input);
  };

  const run = async (patternId: string, input: string) => {
    const r = await ensure(patternId, input);
    if (!r) return;
    if (r.execution_trace.length === 0) {
      setStepIndex(-1);
      setPlaying(false);
      return;
    }
    // Start immediately on step 0 when starting fresh or replaying from end
    setStepIndex((cur) => {
      if (cur < 0 || cur >= r.execution_trace.length - 1) return 0;
      return cur;
    });
    setPlaying(r.execution_trace.length > 1);
  };

  const step = async (patternId: string, input: string) => {
    const r = await ensure(patternId, input);
    if (!r || r.execution_trace.length === 0) return;
    setPlaying(false);
    setStepIndex((cur) => Math.min(cur + 1, r.execution_trace.length - 1));
  };

  const pause = () => setPlaying(false);
  const resume = () => {
    if (result && !finished) setPlaying(true);
  };
  const reset = () => {
    setPlaying(false);
    setStepIndex(-1);
  };
  const showAll = (r: SimulationResult) => {
    setPlaying(false);
    setStepIndex(r.execution_trace.length - 1);
  };
  const clear = () => {
    setResult(null);
    setLoadedKey(null);
    setStepIndex(-1);
    setPlaying(false);
    setError(null);
  };

  const currentStep: TraceStep | null = stepIndex >= 0 ? trace[stepIndex] ?? null : null;
  const currentState: string | null = result
    ? stepIndex < 0
      ? result.initial_state
      : trace[stepIndex]?.to_state ?? result.initial_state
    : null;

  return {
    result,
    loadedKey,
    stepIndex,
    playing,
    loading,
    error,
    speed,
    setSpeed,
    trace,
    finished,
    currentStep,
    currentState,
    simulate,
    run,
    step,
    pause,
    resume,
    reset,
    showAll,
    clear,
  };
}
