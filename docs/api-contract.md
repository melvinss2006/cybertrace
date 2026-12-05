# CyberTrace — API Contract

Base prefix for versioned endpoints: `/api/v1`  
Interactive Swagger UI: `/docs` | OpenAPI JSON: `/openapi.json`

All endpoints below are **Implemented** in `backend/app/routes/`.

---

## 1. Standard Error Format

All errors (including `400`, `401`, `403`, `404`, `409`, `413`, `422`, `429`, `500`) return a consistent JSON envelope without stack traces:

```json
{
  "error": {
    "code": "unauthorized",
    "message": "Invalid authentication credentials",
    "details": null
  }
}
```

---

## 2. Root & Health Endpoints

- `GET /` — Returns basic service metadata (`service`, `version`, `status`, `docs`, `health`, `api_prefix`).
- `GET /health` and `GET /api/v1/health` — Returns `{"status": "ok", "service": "cybertrace-api", "version": "0.1.0", "database": "connected"}` (`503` if DB unavailable).

---

## 3. Authentication (`/api/v1/auth`)

- `POST /api/v1/auth/register` (`201 Created`, rate-limited) — Body: `{email, username, full_name?, password}` → returns `{access_token, token_type, expires_in, user}`. (`409` on duplicate email/username.)
- `POST /api/v1/auth/login` (`200 OK`, rate-limited) — Body: `{email, password}` → returns `{access_token, token_type, expires_in, user}`. (`401` on invalid credentials.)
- `GET /api/v1/auth/me` (`200 OK`, Bearer JWT required) — Returns `UserResponse`.
- `POST /api/v1/auth/logout` (`200 OK`, Bearer JWT required) — Returns confirmation message (client discards stateless JWT).

---

## 4. Uploads, Analyses & Log Explorer

All endpoints below require `Authorization: Bearer <jwt>` and strictly enforce `user_id == current_user.id`.

- `POST /api/v1/uploads` (`201 Created`, `multipart/form-data`: `file`, `is_demo_sample=false`)
  - Validates `.txt`/`.log`/`.csv`, non-empty content, UTF-8 text (rejects binary/null bytes), size limit (`MAX_UPLOAD_SIZE_BYTES`), and sanitizes client filenames.
  - Returns `{uploaded_file, analysis, severity_counts}`.
- `GET /api/v1/analyses?limit=20&offset=0` — Paginated list of user's analyses with `uploaded_file` metadata.
- `GET /api/v1/analyses/{analysis_id}` — `{analysis, severity_counts, category_counts}`.
- `GET /api/v1/analyses/{analysis_id}/logs?q=&source_ip=&event_type=&has_alerts=&limit=50&offset=0` — Paginated `LogEntryResponse` items preserving `line_number`, `raw_line`, normalized fields, and `alert_ids`.
- `GET /api/v1/logs?analysis_id=&q=&source_ip=&event_type=&has_alerts=&limit=50&offset=0` — Global log explorer across user's analyses.

---

## 5. Dashboard, Alerts, Notes & Rules

All endpoints require Bearer JWT and strictly enforce user ownership.

- `GET /api/v1/dashboard/summary` — Returns `{total_uploads, total_analyses, completed_analyses, total_log_entries, total_alerts, open_alerts, severity_counts, status_counts, category_counts, daily_alert_trend, recent_analyses, recent_alerts}` (zeroed defaults when empty).
- `GET /api/v1/alerts?analysis_id=&severity=&category=&status=&source_ip=&q=&limit=25&offset=0` — Paginated `AlertResponse` list.
- `GET /api/v1/alerts/{alert_id}` — Returns `{alert, log_entry, notes}`.
- `PATCH /api/v1/alerts/{alert_id}` — Body: `{status: "open" | "reviewed" | "resolved" | "false_positive"}` → updates status, `reviewed_by`, `reviewed_at`.
- `GET /api/v1/alerts/{alert_id}/notes` — List notes for alert.
- `POST /api/v1/alerts/{alert_id}/notes` — Body: `{content}` → `201 Created`.
- `DELETE /api/v1/alerts/{alert_id}/notes/{note_id}` — Deletes owned note.
- `GET /api/v1/rules` — Lists built-in detection rules seeded in `detection_rules`.

---

## 6. TOC Automata (`/api/v1/automata`)

- `GET /api/v1/automata/patterns` — Lists available patterns (`failed-login-demo`, `suspicious-url-demo`, `sqli-or-nfa-demo`) with `states`, `transitions`, `initial_state`, `accepting_states`, `alphabet_policy`, `equivalent_regex`, `educational_note`, `academic_distinction`, `sample_positive`, and `sample_negative`.
- `GET /api/v1/automata/patterns/{pattern_id}` — Single pattern metadata (`404` if unknown).
- `POST /api/v1/automata/simulate` — Body: `{"pattern_id": "failed-login-demo", "input": "user failed login"}` (max 256 chars) → returns pattern metadata plus `input`, `final_state`, `final_active_states`, `accepted`, and ordered `execution_trace` (`step`, `symbol`, `normalized_symbol`, `from_state`, `to_state`, `from_states`, `to_states`, `matched_prefix`, `is_accepting_after_step`).

---

## 7. PDF Reports (`/api/v1/reports`)

- `GET /api/v1/reports/analyses/{analysis_id}/pdf` (Bearer JWT required, ownership enforced) — Streams `application/pdf` generated from persisted DB records (`Content-Disposition: attachment; filename="cybertrace-report-analysis-{id}.pdf"`).
