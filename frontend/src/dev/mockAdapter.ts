// DEVELOPMENT FIXTURE — NOT REAL DATA.
// Active only when VITE_USE_MOCK=true. It pretends to be Person 1's backend so Person 2
// can preview every page's layout. Delete the folder `src/dev` (and the USE_MOCK lines
// in src/api/client.ts) before final deployment.
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const iso = (daysAgo: number, minutes = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(9, minutes, 0, 0);
  return d.toISOString();
};

/* ---------- Demo detection rules ---------- */
const RULES: any[] = [
  {
    id: "failed-login",
    name: "Failed login attempt",
    regex: "failed\\s+login",
    description: "Matches the phrase 'failed login' (case-insensitive) in a log message.",
    category: "Authentication",
    severity: "medium",
    example: "sshd[2231]: Failed login for admin from 203.0.113.7 port 40022 ssh2",
    rule_type: "regex",
    uses_automaton: true,
    automaton_pattern_id: "failed-login-demo",
  },
  {
    id: "sql-injection",
    name: "SQL injection pattern",
    regex: "(union\\s+select|or\\s+1=1|drop\\s+table)",
    description: "Matches common SQL injection fragments in request lines.",
    category: "Injection",
    severity: "critical",
    example: 'GET /products?id=1 UNION SELECT username,password FROM users HTTP/1.1',
    rule_type: "regex",
    uses_automaton: false,
  },
  {
    id: "suspicious-url",
    name: "Suspicious URL",
    regex: "https?://\\S+\\.(ru|xyz|zip)\\b",
    description: "Matches URLs ending in risky top-level domains.",
    category: "Suspicious URL",
    severity: "medium",
    example: "proxy: outbound request to http://update-check.malware-drop.xyz/payload.zip",
    rule_type: "regex",
    uses_automaton: false,
  },
  {
    id: "brute-force-window",
    name: "Possible brute-force (contextual)",
    regex: "≥ 5 failed logins from one IP within 60 seconds",
    description: "Contextual rule: groups events by source IP and time window. Not a single-line regex.",
    category: "Brute force",
    severity: "high",
    example: null,
    rule_type: "contextual",
    uses_automaton: false,
  },
];
const regexRules = RULES.filter((r) => r.rule_type === "regex");

/* ---------- Demo DFA for the phrase "failed login" ---------- */
const PHRASE = "failed login";
const SYMS = Array.from(new Set(PHRASE.split("")));
const lab = (c: string) => (c === " " ? "␣" : c);
function delta(state: number, c: string): number {
  if (state === PHRASE.length) return state;
  const s = PHRASE.slice(0, state) + c;
  for (let k = Math.min(s.length, PHRASE.length); k > 0; k--) if (s.endsWith(PHRASE.slice(0, k))) return k;
  return 0;
}
function dfaDefinition() {
  const states = Array.from({ length: PHRASE.length + 1 }, (_, i) => ({ id: `q${i}`, label: `q${i}` }));
  const transitions: any[] = [];
  for (let i = 0; i <= PHRASE.length; i++) {
    for (const c of SYMS) transitions.push({ from: `q${i}`, to: `q${delta(i, c)}`, symbol: lab(c) });
    transitions.push({ from: `q${i}`, to: i === PHRASE.length ? `q${i}` : "q0", symbol: "other" });
  }
  return {
    pattern_id: "failed-login-demo",
    name: "Substring 'failed login' (demo DFA)",
    description: "DEMO: accepts any input that contains the phrase 'failed login'.",
    automaton_type: "DFA",
    alphabet: [...SYMS.map(lab), "other"],
    input_policy: "Input is lower-cased and read one character at a time. Characters outside the alphabet are treated as 'other'.",
    states,
    initial_state: "q0",
    accepting_states: [`q${PHRASE.length}`],
    transitions,
  };
}
function dfaRun(input: string) {
  let state = 0;
  const trace: any[] = [];
  Array.from(input.toLowerCase()).forEach((c, i) => {
    const inAlpha = SYMS.includes(c);
    const next = delta(state, c);
    trace.push({
      step: i + 1,
      symbol: inAlpha ? lab(c) : c,
      from_state: `q${state}`,
      to_state: `q${next}`,
      explanation: `Read '${inAlpha ? lab(c) : c}' ${inAlpha ? "" : "(outside the alphabet, treated as 'other') "}in q${state}; moved to q${next}.`,
    });
    state = next;
  });
  return { ...dfaDefinition(), input, execution_trace: trace, final_state: `q${state}`, accepted: state === PHRASE.length };
}

/* ---------- Demo log lines and alerts ---------- */
const RAW: { raw: string; ip: string; level: string; days: number; min: number }[] = [
  { raw: "web01 sshd[2211]: Accepted password for alice from 198.51.100.23 port 51122 ssh2", ip: "198.51.100.23", level: "INFO", days: 4, min: 3 },
  { raw: "web01 sshd[2231]: Failed login for admin from 203.0.113.7 port 40022 ssh2", ip: "203.0.113.7", level: "WARN", days: 0, min: 1 },
  { raw: "web01 sshd[2232]: Failed login for admin from 203.0.113.7 port 40024 ssh2", ip: "203.0.113.7", level: "WARN", days: 0, min: 2 },
  { raw: "web01 sshd[2233]: Failed login for root from 203.0.113.7 port 40027 ssh2", ip: "203.0.113.7", level: "WARN", days: 0, min: 3 },
  { raw: "web01 sshd[2234]: failed login for root from 203.0.113.7 port 40031 ssh2", ip: "203.0.113.7", level: "WARN", days: 0, min: 4 },
  { raw: "web01 sshd[2235]: Failed login for ubuntu from 203.0.113.7 port 40035 ssh2", ip: "203.0.113.7", level: "WARN", days: 0, min: 5 },
  { raw: '192.0.2.44 "GET /products?id=1 UNION SELECT username,password FROM users HTTP/1.1" 200 512', ip: "192.0.2.44", level: "INFO", days: 1, min: 14 },
  { raw: '198.51.100.23 "GET /index.html HTTP/1.1" 200 1024', ip: "198.51.100.23", level: "INFO", days: 1, min: 20 },
  { raw: "proxy: outbound request to http://update-check.malware-drop.xyz/payload.zip from 198.51.100.77", ip: "198.51.100.77", level: "WARN", days: 2, min: 8 },
  { raw: "cron[881]: job nightly-backup completed in 42s", ip: "", level: "INFO", days: 3, min: 0 },
  { raw: "db01 postgres[404]: connection timeout after 30s", ip: "", level: "ERROR", days: 3, min: 12 },
  { raw: "web01 nginx[77]: worker process restarted", ip: "", level: "INFO", days: 0, min: 30 },
];

interface MockAlert {
  [k: string]: any;
}
const LOGS: any[] = RAW.map((r, i) => {
  const matches: any[] = [];
  const hit: string[] = [];
  regexRules.forEach((rule) => {
    const m = new RegExp(rule.regex, "i").exec(r.raw);
    if (m) {
      matches.push({ start: m.index, end: m.index + m[0].length, rule_id: rule.id });
      hit.push(rule.id);
    }
  });
  return {
    id: i + 1,
    line_number: i + 1,
    raw: r.raw,
    timestamp: iso(r.days, r.min),
    level: r.level,
    ip: r.ip,
    suspicious: hit.length > 0,
    matches,
    alerts: [] as any[],
    _hits: hit,
  };
});

const ALERTS: MockAlert[] = [];
let alertId = 1;
LOGS.forEach((l) => {
  l._hits.forEach((rid: string) => {
    const rule = RULES.find((r) => r.id === rid)!;
    ALERTS.push({
      id: alertId++,
      timestamp: l.timestamp,
      category: rule.category,
      severity: rule.severity,
      source_ip: l.ip || null,
      log_entry: l.raw,
      rule_id: rule.id,
      rule_name: rule.name,
      status: "open",
      analysis_id: 1,
      line_number: l.line_number,
      notes: [],
    });
  });
});
// One contextual alert, linked to the 5th failed login.
const fifth = LOGS[5];
ALERTS.push({
  id: alertId++,
  timestamp: fifth.timestamp,
  category: "Brute force",
  severity: "high",
  source_ip: fifth.ip,
  log_entry: fifth.raw,
  rule_id: "brute-force-window",
  rule_name: "Possible brute-force (contextual)",
  status: "open",
  analysis_id: 1,
  line_number: fifth.line_number,
  notes: [],
});
LOGS.forEach((l) => {
  l.alerts = ALERTS.filter((a) => a.line_number === l.line_number).map((a) => ({
    id: a.id,
    severity: a.severity,
    rule_name: a.rule_name,
    category: a.category,
  }));
});

const sevCounts = () => {
  const c = { critical: 0, high: 0, medium: 0, low: 0 } as Record<string, number>;
  ALERTS.forEach((a) => (c[a.severity] += 1));
  return c;
};

const ANALYSES: any[] = [
  {
    id: 1,
    filename: "demo-sample.log",
    status: "completed",
    progress: 100,
    total_entries: LOGS.length,
    processed_entries: LOGS.length,
    suspicious_count: LOGS.filter((l) => l.suspicious).length,
    severity_counts: sevCounts(),
    created_at: iso(0, 0),
  },
];
const polls = new Map<number, number>();
const uploads = new Map<number, string>();
let nextId = 2;

/* ---------- Adapter ---------- */
function respond(config: InternalAxiosRequestConfig, data: any, status = 200, headers: any = {}): Promise<AxiosResponse> {
  const response = { data, status, statusText: status < 400 ? "OK" : "Error", headers, config, request: {} } as AxiosResponse;
  if (status >= 400) {
    return Promise.reject(new AxiosError(String(data?.detail ?? "Error"), "ERR_BAD_REQUEST", config, null, response));
  }
  return Promise.resolve(response);
}

export const mockAdapter: AxiosAdapter = async (config) => {
  await delay(250);
  const method = (config.method ?? "get").toLowerCase();
  const url = (config.url ?? "").split("?")[0];
  const p = (config.params ?? {}) as Record<string, any>;
  let body: any = config.data;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      /* leave as is */
    }
  }
  const ok = (d: any, h: any = {}) => respond(config, d, 200, h);
  const err = (status: number, detail: string) => respond(config, { detail }, status);
  let m: RegExpMatchArray | null;

  if (url === "/health") return ok({ status: "demo" });
  if (url === "/api/v1/auth/register" && method === "post") return ok({ ok: true });
  if (url === "/api/v1/auth/login" && method === "post") return ok({ access_token: "demo-token", token_type: "bearer" });

  if (url === "/api/v1/uploads" && method === "post") {
    const file = body instanceof FormData ? (body.get("file") as File | null) : null;
    const id = nextId++;
    uploads.set(id, file?.name ?? "uploaded.log");
    return ok({ id, filename: file?.name ?? "uploaded.log", size: file?.size ?? 0 });
  }

  if (url === "/api/v1/analyses" && method === "post") {
    const id = nextId++;
    const a = { id, file_id: body?.file_id, filename: uploads.get(Number(body?.file_id)) ?? "uploaded.log", status: "processing", progress: 0, total_entries: LOGS.length, processed_entries: 0, created_at: new Date().toISOString() };
    ANALYSES.push(a);
    polls.set(id, 0);
    return ok(a);
  }
  if (url === "/api/v1/analyses" && method === "get") return ok(ANALYSES);
  if ((m = url.match(/^\/api\/v1\/analyses\/(\d+)\/report$/))) {
    const pdf =
      "%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n" +
      "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 100]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n" +
      "4 0 obj<</Length 66>>stream\nBT /F1 14 Tf 20 50 Td (DEMO REPORT - not real data) Tj ET\nendstream endobj\n" +
      "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF";
    return ok(new Blob([pdf], { type: "application/pdf" }), {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="demo-report-${m[1]}.pdf"`,
    });
  }
  if ((m = url.match(/^\/api\/v1\/analyses\/(\d+)$/)) && method === "get") {
    const id = Number(m[1]);
    const a = ANALYSES.find((x) => x.id === id);
    if (!a) return err(404, "Analysis not found");
    if (a.status === "processing") {
      const step = (polls.get(id) ?? 0) + 1;
      polls.set(id, step);
      a.progress = Math.min(100, step * 25);
      a.processed_entries = Math.round((a.progress / 100) * a.total_entries);
      if (a.progress >= 100) {
        a.status = "completed";
        a.suspicious_count = LOGS.filter((l) => l.suspicious).length;
        a.severity_counts = sevCounts();
      }
    }
    return ok({ ...a });
  }

  if (url === "/api/v1/dashboard") {
    const byDate = new Map<string, number>();
    ALERTS.forEach((a) => {
      const d = String(a.timestamp).slice(0, 10);
      byDate.set(d, (byDate.get(d) ?? 0) + 1);
    });
    const cats = new Map<string, number>();
    ALERTS.forEach((a) => cats.set(a.category, (cats.get(a.category) ?? 0) + 1));
    const done = ANALYSES.filter((a) => a.status === "completed");
    return ok({
      total_files: ANALYSES.length,
      total_entries: done.reduce((s, a) => s + (a.total_entries ?? 0), 0),
      suspicious_entries: LOGS.filter((l) => l.suspicious).length,
      severity_counts: sevCounts(),
      category_distribution: Array.from(cats, ([category, count]) => ({ category, count })),
      daily_trend: Array.from(byDate, ([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date)),
      recent_analyses: [...ANALYSES].reverse().slice(0, 5),
      latest_alerts: [...ALERTS].reverse().slice(0, 5),
    });
  }

  if (url === "/api/v1/alerts" && method === "get") {
    let list = [...ALERTS];
    if (p.severity) list = list.filter((a) => a.severity === p.severity);
    if (p.category) list = list.filter((a) => a.category === p.category);
    if (p.status) list = list.filter((a) => a.status === p.status);
    if (p.date) list = list.filter((a) => String(a.timestamp).startsWith(p.date));
    if (p.search) list = list.filter((a) => JSON.stringify(a).toLowerCase().includes(String(p.search).toLowerCase()));
    return ok(list.map(({ notes, ...rest }) => rest));
  }
  if ((m = url.match(/^\/api\/v1\/alerts\/(\d+)\/notes$/)) && method === "post") {
    const a = ALERTS.find((x) => x.id === Number(m![1]));
    if (!a) return err(404, "Alert not found");
    const n = { id: Date.now(), note: body.note, created_at: new Date().toISOString(), author: "demo user" };
    a.notes.push(n);
    return ok(n);
  }
  if ((m = url.match(/^\/api\/v1\/alerts\/(\d+)$/))) {
    const a = ALERTS.find((x) => x.id === Number(m![1]));
    if (!a) return err(404, "Alert not found");
    if (method === "patch") a.status = body.status;
    return ok({ ...a });
  }

  if (url === "/api/v1/logs") {
    let list = [...LOGS];
    if (p.q) list = list.filter((l) => l.raw.toLowerCase().includes(String(p.q).toLowerCase()));
    if (p.date) list = list.filter((l) => String(l.timestamp).startsWith(p.date));
    if (p.ip) list = list.filter((l) => l.ip.includes(String(p.ip)));
    if (p.level) list = list.filter((l) => l.level === p.level);
    if (p.suspicious) list = list.filter((l) => l.suspicious);
    const size = Number(p.page_size ?? 50);
    const page = Number(p.page ?? 1);
    return ok({ items: list.slice((page - 1) * size, page * size).map(({ _hits, ...r }) => r), total: list.length });
  }

  if (url === "/api/v1/rules" && method === "get") return ok(RULES);
  if (url === "/api/v1/rules/test" && method === "post") {
    const text: string = body.text ?? "";
    const rules = body.rule_id ? RULES.filter((r) => r.id === body.rule_id) : RULES;
    const results = rules.map((r) => {
      if (r.rule_type === "contextual") {
        return { rule_id: r.id, rule_name: r.name, matched: false, explanation: "Contextual rule: it counts events across many lines (5+ failed logins from one IP within 60 s). A single line cannot match it on its own." };
      }
      const mm = new RegExp(r.regex, "i").exec(text);
      return mm
        ? { rule_id: r.id, rule_name: r.name, matched: true, span: [mm.index, mm.index + mm[0].length], matched_text: mm[0], explanation: `The text contains "${mm[0]}", which fits the pattern ${r.regex}.` }
        : { rule_id: r.id, rule_name: r.name, matched: false, explanation: `No part of the text fits the pattern ${r.regex}.` };
    });
    return ok({ results });
  }
  if (url === "/api/v1/detect/explain" && method === "post") {
    const text: string = body.text ?? "";
    const rule = body.rule_id ? RULES.find((r) => r.id === body.rule_id) : regexRules.find((r) => new RegExp(r.regex, "i").test(text));
    const regexHit = !!rule && rule.rule_type === "regex" && new RegExp(rule.regex, "i").test(text);
    const usesDfa = !!rule?.uses_automaton;
    const dfaHit = usesDfa ? dfaRun(text).accepted : null;
    const contextual = rule?.rule_type === "contextual";
    const flagged = regexHit || contextual;
    return ok({
      input: text,
      stages: [
        { key: "input", label: "Input log entry", applied: true, detail: `${text.length} characters` },
        { key: "preprocessing", label: "Text processing", applied: true, detail: "Case-folded copy used for matching; the original line is preserved." },
        { key: "regex", label: "Regex matching", applied: !!rule && !contextual, matched: rule && !contextual ? regexHit : null, detail: rule?.regex },
        { key: "automaton", label: "Automata recognition", applied: usesDfa, matched: dfaHit, detail: usesDfa ? "DFA for the phrase 'failed login'" : "This rule does not use a DFA" },
        { key: "contextual", label: "Contextual detection", applied: !!contextual, matched: contextual ? true : null, detail: contextual ? "5+ failures from one IP within 60 s" : undefined },
        { key: "result", label: "Detection result", applied: true, matched: flagged },
      ],
      flagged,
      flagged_by: contextual ? "contextual" : regexHit ? "regex" : null,
      rule_id: rule?.id ?? null,
      rule_name: rule?.name ?? null,
      uses_automaton: usesDfa,
      automaton_pattern_id: rule?.automaton_pattern_id ?? null,
      explanation: flagged
        ? contextual
          ? "Flagged by a contextual rule that groups events by IP address and time window."
          : `Flagged because the text matches the regular expression ${rule!.regex}.${usesDfa ? " The DFA also accepts it (the phrase occurs as a substring)." : ""}`
        : "No rule matched this entry.",
    });
  }

  if (url === "/api/v1/automata/patterns") {
    return ok([
      {
        id: "failed-login-demo",
        name: "Substring 'failed login' (demo DFA)",
        description: "DEMO: accepts any input that contains the phrase 'failed login'.",
        regex: "failed\\s+login",
        examples: [
          { label: "Accepted", input: "user failed login from 203.0.113.7" },
          { label: "Rejected", input: "user logged in successfully" },
          { label: "Almost", input: "failed logout" },
        ],
      },
    ]);
  }
  if (url === "/api/v1/automata/simulate" && method === "post") {
    if (body.pattern_id !== "failed-login-demo") return err(404, "Unknown pattern");
    return ok(dfaRun(String(body.input ?? "")));
  }
  if ((m = url.match(/^\/api\/v1\/automata\/([\w-]+)$/))) {
    if (m[1] !== "failed-login-demo") return err(404, "Unknown pattern");
    return ok(dfaDefinition());
  }

  return err(404, `DEMO MODE: no mock for ${method.toUpperCase()} ${url}`);
};
