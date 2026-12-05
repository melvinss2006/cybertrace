# CyberTrace — Final Integrated API Contract

Base prefix for versioned endpoints: `/api/v1`  
Local Backend Dev URL: `http://127.0.0.1:8000` | Frontend Dev URL: `http://localhost:5173`  
Interactive Swagger UI: `/docs` | OpenAPI JSON: `/openapi.json`

All endpoints below are **Implemented & Verified** on `integration`.

---

## Answers to Frontend Integration Questions (`docs/frontend-api-expectations.md`)

1. **Base URL**: `http://127.0.0.1:8000` locally (or deployed API URL via `VITE_API_BASE_URL`).
2. **Paths**: Every path in `frontend/src/api/endpoints.ts` is supported directly (plus `/api/v1/dashboard/summary`, `/api/v1/automata/patterns/{id}`, and `/api/v1/reports/analyses/{id}/pdf`).
3. **Login / Register**: JSON `{email, password}` (`username` optional on `/register`; auto-derived if omitted).
4. **Alert statuses**: `open`, `investigating`, `reviewed`, `resolved`, `false_positive`.
5. **Upload limits**: `.txt`, `.log`, `.csv` up to **50 MB** (`MAX_UPLOAD_SIZE_BYTES=52428800`), UTF-8 plain text only (empty and binary files rejected).
6. **Analysis progress**: `POST /api/v1/uploads` validates, parses, and runs detection; `POST /api/v1/analyses` (`{file_id}`) and `GET /api/v1/analyses/{id}` return `progress` (`0–100`), `total_entries`, `processed_entries`, `suspicious_count`, and `severity_counts`.
7. **Automata definitions**: Returned dynamically from `GET /api/v1/automata/patterns` and `GET /api/v1/automata/{pattern_id}` (`failed-login-demo`, `suspicious-url-demo`, `sqli-or-nfa-demo`).

---

## 1. Standard Error Format

All errors return both FastAPI-compatible `detail` and structured `error` without stack traces:

```json
{
  "detail": "Invalid email or password.",
  "error": {
    "code": "invalid_credentials",
    "message": "Invalid email or password.",
    "details": null
  }
}
```

---

## 2. Health & Authentication

- `GET /` — Service metadata (`service`, `version`, `status`, `docs`, `health`, `api_prefix`).
- `GET /health` & `GET /api/v1/health` — Database & API health (`200` / `503`).
- `POST /api/v1/auth/register` (`201`, rate-limited) — `{email, password, username?, full_name?}` → `{access_token, token_type, expires_in, user}`.
- `POST /api/v1/auth/login` (`200`, rate-limited) — `{email, password}` → `{access_token, token_type, expires_in, user}`.
- `GET /api/v1/auth/me` (`200`, Bearer JWT) — Authenticated user profile.
- `POST /api/v1/auth/logout` (`200`, Bearer JWT) — Stateless logout confirmation.

---

## 3. Uploads, Analyses, Logs & Reports

- `POST /api/v1/uploads` (`201`, `multipart/form-data`: `file`, `is_demo_sample?`) → `{id, filename, size, uploaded_file, analysis, severity_counts}`.
- `POST /api/v1/analyses` (`200`) — `{file_id}` → `Analysis`.
- `GET /api/v1/analyses` — `{total, limit, offset, items: Analysis[]}`.
- `GET /api/v1/analyses/{id}` — `Analysis`.
- `GET /api/v1/analyses/{id}/report` & `GET /api/v1/reports/analyses/{id}/pdf` — Streams `application/pdf` (`Content-Disposition` exposed via CORS).
- `GET /api/v1/logs` & `GET /api/v1/analyses/{id}/logs` — Filters: `q`, `date`, `ip`/`source_ip`, `level`, `suspicious`/`has_alerts`, `page`, `page_size`, `limit`, `offset` → `{items: LogEntry[], total}`.

---

## 4. Dashboard, Alerts, Rules & Pipeline Explain

- `GET /api/v1/dashboard` & `GET /api/v1/dashboard/summary` → `{total_files, total_entries, suspicious_entries, severity_counts, category_distribution, daily_trend, recent_analyses, latest_alerts, ...}`.
- `GET /api/v1/alerts` — Filters: `severity`, `category`, `status`, `date`, `search`/`q`, `source_ip`, `analysis_id` → `{items: Alert[], total}`.
- `GET /api/v1/alerts/{id}` → `Alert` (with `log_entry` string, `notes[]`, and `log_entry_detail`).
- `PATCH /api/v1/alerts/{id}` — `{status}` → updated `Alert`.
- `GET/POST/DELETE /api/v1/alerts/{id}/notes` — `POST` accepts `{note}` or `{content}`.
- `GET /api/v1/rules` — `DetectionRule[]` with `uses_automaton` and `automaton_pattern_id`.
- `POST /api/v1/rules/test` — `{text, rule_id?}` → `{results: RuleMatchResult[]}`.
- `POST /api/v1/detect/explain` — `{text, rule_id?}` → 6-stage `PipelineResult`.

---

## 5. TOC Automata

- `GET /api/v1/automata/patterns` — List of patterns with `id`, `pattern_id`, `name`, `regex`, `examples`, `states`, `transitions` (`from`/`to`/`from_state`/`to_state`), `initial_state`, `accepting_states`.
- `GET /api/v1/automata/{pattern_id}` & `GET /api/v1/automata/patterns/{pattern_id}` — Single automaton definition.
- `POST /api/v1/automata/simulate` — `{pattern_id, input}` → `SimulationResult` with authoritative `accepted`, `final_state`, `final_active_states`, and `execution_trace`.
