# CyberTrace — what the frontend expects from the backend

Written by Person 2 (frontend). **Person 1: please confirm or correct every line.**
Final agreed version should live in `docs/api-contract.md`.

All paths live in ONE frontend file: `frontend/src/api/endpoints.ts`.
All response shapes live in ONE file: `frontend/src/types/index.ts`.
If you change something here, Person 2 edits only those two files.

Base URL comes from `VITE_API_BASE_URL`. Auth header on every private call: `Authorization: Bearer <token>`.
Errors: `{ "detail": "readable message" }` (FastAPI default) with a proper HTTP status.
CORS must allow the frontend origin (`http://localhost:5173` for development, plus the deployed URL).

## Questions for Person 1 (please answer)
1. Backend base URL for local dev and (later) deployed?
2. Do all paths below match? Which differ?
3. Login: JSON `{email, password}` (assumed) or OAuth2 form data (`username`/`password`)?
4. Alert status values — assumed: `open, investigating, reviewed, resolved, false_positive`.
5. Allowed upload types/size limit (frontend assumes .txt .log .csv, 50 MB).
6. Does analysis expose real progress (`progress` 0–100, or processed/total entries)?
7. DFA definition: states, alphabet/tokenization, transition table, example inputs.

## Endpoints

| Purpose | Method + path | Request | Response |
|---|---|---|---|
| Health | `GET /health` | – | 2xx when up |
| Register | `POST /api/v1/auth/register` | `{email, password}` | 201/200 |
| Login | `POST /api/v1/auth/login` | `{email, password}` | `{access_token, token_type}` |
| Upload | `POST /api/v1/uploads` | multipart field `file` | `{id, filename, size}` |
| Start analysis | `POST /api/v1/analyses` | `{file_id}` | `Analysis` |
| Analysis status | `GET /api/v1/analyses/{id}` | – | `Analysis` (polled every 1.5 s until `completed`/`failed`) |
| List analyses | `GET /api/v1/analyses` | – | `Analysis[]` |
| PDF report | `GET /api/v1/analyses/{id}/report` | – | `application/pdf` file |
| Dashboard | `GET /api/v1/dashboard` | – | `DashboardData` |
| Alerts list | `GET /api/v1/alerts` | query: `severity, category, status, date (YYYY-MM-DD), search` | `Alert[]` |
| Alert detail | `GET /api/v1/alerts/{id}` | – | `Alert` incl. `notes[]` |
| Change status | `PATCH /api/v1/alerts/{id}` | `{status}` | `Alert` |
| Add note | `POST /api/v1/alerts/{id}/notes` | `{note}` | `AlertNote` |
| Log search | `GET /api/v1/logs` | query: `q, date, ip, level, suspicious, page, page_size` | `{items: LogEntry[], total}` |
| Rules | `GET /api/v1/rules` | – | `DetectionRule[]` |
| Test rules | `POST /api/v1/rules/test` | `{text, rule_id?}` | `{results: RuleMatchResult[]}` |
| Explain pipeline | `POST /api/v1/detect/explain` | `{text, rule_id?}` | `PipelineResult` |
| Automata list | `GET /api/v1/automata/patterns` | – | `AutomatonPattern[]` (with `examples`) |
| Automaton definition | `GET /api/v1/automata/{pattern_id}` | – | `AutomatonDefinition` |
| Simulate | `POST /api/v1/automata/simulate` | `{pattern_id, input}` | `SimulationResult` |

Lists may be a bare array or `{items: [...]}` — the frontend accepts both.

## Shapes (see `frontend/src/types/index.ts` for the exact TypeScript)

- **Analysis**: `id, filename, status (queued|processing|completed|failed), progress?, total_entries?, processed_entries?, suspicious_count?, severity_counts?{critical,high,medium,low}, created_at?, error?`
- **Alert**: `id, timestamp, category, severity, source_ip, log_entry, rule_id, rule_name, status, analysis_id, line_number, notes[]`
- **LogEntry**: `id, line_number, raw (unchanged original line), timestamp, level, ip, suspicious, matches?[{start,end}], alerts?[{id,severity}]`
- **DashboardData**: `total_files, total_entries, suspicious_entries, severity_counts{...}, category_distribution[{category,count}], daily_trend[{date,count}], recent_analyses[], latest_alerts[]`
- **DetectionRule**: `id, name, regex, description, category, severity, example, rule_type, uses_automaton, automaton_pattern_id`
- **SimulationResult / AutomatonDefinition**: `pattern_id, automaton_type, states[{id,label}], alphabet?, input_policy?, initial_state, accepting_states[], transitions[{from,to,symbol}], execution_trace[{step,symbol,from_state,to_state,explanation?}], final_state, accepted`
- **PipelineResult**: `stages[{key,label,applied,matched,detail}]` (keys: input, preprocessing, regex, automaton, contextual, result), `flagged, flagged_by (stage key), rule_id, rule_name, uses_automaton, automaton_pattern_id, explanation`

## Rules the frontend follows
- It never computes DFA transitions, acceptance, alerts or dashboard numbers itself.
- `uses_automaton` / `automaton_pattern_id` decide whether the DFA trace is shown. Not every rule uses a DFA.
