import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Cpu,
  Database,
  FileCheck,
  FileUp,
  Play,
  RotateCcw,
  ScanText,
} from "lucide-react";
import { Button, Card, cx } from "../../components/ui";

interface PipelineSample {
  id: string;
  label: string;
  line: string;
  parsedSummary: string;
  engineSummary: string;
  storageSummary: string;
  outputSummary: string;
}

const SAMPLES: PipelineSample[] = [
  {
    id: "failed-login",
    label: "Failed Login",
    line: "2026-12-05T08:11:10Z WARN auth: user bob failed login from 203.0.113.42",
    parsedSummary: "Timestamp=08:11:10Z, Level=WARN, IP=203.0.113.42, User=bob",
    engineSummary: "Matches RULE-FAILED-LOGIN regex & DFA (q0 → q12 ACCEPTED)",
    storageSummary: "Persisted as Low-severity alert in PostgreSQL alerts table",
    outputSummary: "Counted on Dashboard Donut & included in PDF Report",
  },
  {
    id: "sqli",
    label: "SQL Injection Probe",
    line: "2026-12-05T08:16:40Z ERROR web: 192.0.2.88 GET /search?q=1%20OR%201=1-- 400",
    parsedSummary: "Timestamp=08:16:40Z, Level=ERROR, IP=192.0.2.88, Method=GET",
    engineSummary: "URL-decoded & matched RULE-SQL-INJECTION (boolean tautology)",
    storageSummary: "Persisted as High-severity injection alert in PostgreSQL",
    outputSummary: "Flagged in Security Alerts & highlighted in Log Explorer",
  },
  {
    id: "traversal",
    label: "Suspicious URL",
    line: "2026-12-05T08:17:05Z WARN web: 192.0.2.99 GET /../../../../app/config.bak 403",
    parsedSummary: "Timestamp=08:17:05Z, Level=WARN, IP=192.0.2.99, Status=403",
    engineSummary: "Matches RULE-SUSPICIOUS-URL & traversal DFA ('../' → q3 ACCEPTED)",
    storageSummary: "Persisted as Medium-severity web_probe alert in PostgreSQL",
    outputSummary: "Added to Threat Distribution & downloadable PDF evidence",
  },
  {
    id: "normal",
    label: "Normal Traffic",
    line: "2026-12-05T10:00:00Z INFO web: 10.0.0.15 GET /dashboard 200",
    parsedSummary: "Timestamp=10:00:00Z, Level=INFO, IP=10.0.0.15 (private), Status=200",
    engineSummary: "All 6 deterministic rules evaluated → 0 pattern matches",
    storageSummary: "Stored as clean LogEntry row in PostgreSQL (0 alerts)",
    outputSummary: "Increments total entries scanned; no false-positive alert",
  },
];

const STAGES = [
  { key: "upload", title: "1. Log File Upload", short: ".log / .txt / .csv validation", icon: FileUp },
  { key: "parser", title: "2. Parser & Normaliser", short: "Timestamp, IP, level, message", icon: ScanText },
  { key: "engine", title: "3. Detection Engine", short: "Regex + DFA state evaluation", icon: Cpu },
  { key: "storage", title: "4. Scoring & PostgreSQL", short: "Persist entries & alerts", icon: Database },
  { key: "output", title: "5. Dashboard & PDF", short: "Charts, triage & PDF export", icon: FileCheck },
] as const;

export default function PipelineFlowAnimation() {
  const [sampleId, setSampleId] = useState<string>(SAMPLES[0].id);
  const [activeStage, setActiveStage] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);

  const sample = SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[0];

  useEffect(() => {
    if (!playing) return;
    if (activeStage >= STAGES.length - 1) {
      const stopTimer = setTimeout(() => setPlaying(false), 1100);
      return () => clearTimeout(stopTimer);
    }
    const timer = setTimeout(() => {
      setActiveStage((prev) => Math.min(prev + 1, STAGES.length - 1));
    }, 1050);
    return () => clearTimeout(timer);
  }, [playing, activeStage]);

  function replay() {
    setActiveStage(0);
    setPlaying(true);
  }

  function reset() {
    setPlaying(false);
    setActiveStage(0);
  }

  const stageExplanations = [
    "Validates file extension (.txt, .log, .csv), rejects empty/binary files, computes SHA-256 hash, and stores safely.",
    sample.parsedSummary,
    sample.engineSummary,
    sample.storageSummary,
    sample.outputSummary,
  ];

  const packetPercent = (activeStage / (STAGES.length - 1)) * 100;

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-fg">
            End-to-End Log Analysis Pipeline
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            Interactive overview of how CyberTrace ingests, parses, evaluates, persists, and reports an uploaded log entry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={replay}>
            <Play className="h-4 w-4" /> Replay Pipeline Flow
          </Button>
          <Button onClick={reset} disabled={activeStage === 0 && !playing}>
            <RotateCcw className="h-4 w-4" /> Reset
          </Button>
        </div>
      </div>

      {/* Optional sample log line selector */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
          Sample log line:
        </span>
        {SAMPLES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setSampleId(s.id);
              setActiveStage(0);
              setPlaying(true);
            }}
            className={cx(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              s.id === sampleId
                ? "border-accent bg-accent-tint text-accent"
                : "border-border bg-muted text-fg-secondary hover:border-accent/40 hover:text-fg"
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="mt-3 rounded-lg border border-border bg-canvas px-3.5 py-2.5 font-mono text-xs text-fg-secondary">
        {sample.line}
      </div>

      {/* Animated data packet track */}
      <div className="relative mt-6 hidden px-8 md:block">
        <div className="h-1.5 w-full rounded-full bg-elevated" />
        <motion.div
          className="absolute left-8 top-0 h-1.5 rounded-full bg-accent"
          animate={{ width: `calc(${packetPercent}% * 0.92)` }}
          transition={{ duration: 0.45, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-accent-contrast bg-accent shadow-[0_0_12px_rgba(139,92,246,0.7)]"
          animate={{ left: `calc(2rem + ${packetPercent}% * 0.90)` }}
          transition={{ type: "spring", stiffness: 220, damping: 24 }}
        />
      </div>

      {/* 5 Stage Cards */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {STAGES.map((st, idx) => {
          const Icon = st.icon;
          const isCurrent = idx === activeStage;
          const isDone = idx < activeStage;
          return (
            <motion.button
              key={st.key}
              type="button"
              onClick={() => {
                setPlaying(false);
                setActiveStage(idx);
              }}
              animate={{
                scale: isCurrent ? 1.02 : 1,
                y: isCurrent ? -2 : 0,
              }}
              transition={{ duration: 0.2 }}
              className={cx(
                "flex flex-col items-start rounded-xl border p-4 text-left transition-colors",
                isCurrent
                  ? "border-accent bg-accent-tint shadow-sm"
                  : isDone
                  ? "border-accent/40 bg-elevated/60"
                  : "border-border bg-muted/50 hover:border-accent/30"
              )}
            >
              <div
                className={cx(
                  "mb-2.5 flex h-9 w-9 items-center justify-center rounded-lg border",
                  isCurrent
                    ? "border-accent bg-accent text-accent-contrast"
                    : isDone
                    ? "border-accent/40 bg-accent-tint text-accent"
                    : "border-border bg-surface text-fg-muted"
                )}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="text-xs font-bold text-fg">{st.title}</div>
              <div className="mt-1 text-[11px] leading-relaxed text-fg-muted">{st.short}</div>
            </motion.button>
          );
        })}
      </div>

      {/* Plain-English explanation of active stage */}
      <motion.div
        key={`${sample.id}-${activeStage}`}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="mt-4 rounded-xl border border-accent/30 bg-elevated/60 px-4 py-3 text-sm"
      >
        <span className="font-semibold text-accent">{STAGES[activeStage].title}: </span>
        <span className="text-fg">{stageExplanations[activeStage]}</span>
      </motion.div>
    </Card>
  );
}
