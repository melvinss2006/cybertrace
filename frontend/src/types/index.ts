// TypeScript shapes for everything the backend returns.
// These are the frontend's EXPECTATIONS. Person 1 must confirm/adjust them
// (see docs/frontend-api-expectations.md). Change them here in ONE place.

export type Severity = "critical" | "high" | "medium" | "low";
export type AlertStatus =
  | "open"
  | "reviewed"
  | "investigating"
  | "resolved"
  | "false_positive";

export interface TokenResponse {
  access_token: string;
  token_type?: string;
}

export interface FileUploadResponse {
  id: number | string;
  filename: string;
  size?: number;
}

export type AnalysisStatus = "queued" | "processing" | "completed" | "failed";

export interface Analysis {
  id: number | string;
  file_id?: number | string;
  filename: string;
  status: AnalysisStatus;
  progress?: number | null; // 0-100, real progress from the backend
  total_entries?: number | null;
  processed_entries?: number | null;
  suspicious_count?: number | null;
  severity_counts?: Partial<Record<Severity, number>>;
  created_at?: string;
  completed_at?: string | null;
  error?: string | null;
}

export interface AlertNote {
  id: number | string;
  note: string;
  created_at: string;
  author?: string;
}

export interface Alert {
  id: number | string;
  timestamp: string;
  category: string;
  severity: Severity;
  source_ip?: string | null;
  log_entry: string;
  rule_id?: string | null;
  rule_name?: string | null;
  status: AlertStatus;
  analysis_id?: number | string | null;
  line_number?: number | null;
  notes?: AlertNote[];
}

export interface AlertFilters {
  severity?: Severity | "";
  category?: string;
  status?: AlertStatus | "";
  date?: string;
  search?: string;
}

export interface LogEntry {
  id: number | string;
  line_number: number;
  raw: string; // original line, exactly as received
  timestamp?: string | null;
  level?: string | null;
  ip?: string | null;
  suspicious: boolean;
  matches?: { start: number; end: number; rule_id?: string }[];
  alerts?: {
    id: number | string;
    severity: Severity;
    rule_name?: string;
    category?: string;
  }[];
}

export interface LogFilters {
  q?: string;
  date?: string;
  ip?: string;
  level?: string;
  suspicious?: boolean;
  page?: number;
  page_size?: number;
}

export interface Paged<T> {
  items: T[];
  total?: number;
}

export interface DashboardData {
  total_files: number;
  total_entries: number;
  suspicious_entries: number;
  severity_counts: Record<Severity, number>;
  category_distribution: { category: string; count: number }[];
  daily_trend: { date: string; count: number }[];
  recent_analyses: Analysis[];
  latest_alerts: Alert[];
}

export interface DetectionRule {
  id: string;
  name: string;
  regex: string;
  description?: string;
  category?: string;
  severity?: Severity;
  example?: string | null;
  rule_type?: string; // e.g. "regex" | "contextual"
  uses_automaton?: boolean;
  automaton_pattern_id?: string | null;
}

export interface RuleMatchResult {
  rule_id: string;
  rule_name?: string;
  matched: boolean;
  span?: [number, number] | null;
  matched_text?: string | null;
  explanation?: string;
}

export interface AutomatonState {
  id: string;
  label?: string;
}
export interface AutomatonTransition {
  from: string;
  to: string;
  symbol: string;
}
export interface AutomatonDefinition {
  pattern_id: string;
  name?: string;
  description?: string;
  automaton_type?: string;
  states: AutomatonState[];
  alphabet?: string[];
  input_policy?: string;
  initial_state: string;
  accepting_states: string[];
  transitions: AutomatonTransition[];
}
export interface TraceStep {
  step: number;
  symbol: string;
  from_state: string;
  to_state: string;
  explanation?: string;
}
export interface SimulationResult extends AutomatonDefinition {
  input?: string;
  execution_trace: TraceStep[];
  final_state: string;
  accepted: boolean;
}
export interface AutomatonPattern {
  id: string;
  name: string;
  description?: string;
  regex?: string;
  examples?: { label?: string; input: string }[];
}

export interface PipelineStage {
  key: string; // input | preprocessing | regex | automaton | contextual | result
  label: string;
  applied: boolean;
  matched?: boolean | null;
  detail?: string;
}
export interface PipelineResult {
  input?: string;
  stages: PipelineStage[];
  flagged: boolean;
  flagged_by?: string | null; // stage key that identified the pattern
  rule_id?: string | null;
  rule_name?: string | null;
  uses_automaton?: boolean;
  automaton_pattern_id?: string | null;
  explanation?: string;
}
