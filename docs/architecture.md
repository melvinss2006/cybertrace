# CyberTrace — System Architecture

## 1. High-Level Overview

CyberTrace is a full-stack web application for cybersecurity log pattern detection, investigation, reporting, and Theory of Computation (TOC) automata simulation.

- **Frontend (`frontend/`, Person 2)**: React + Vite + TypeScript + Tailwind CSS + Recharts + Framer Motion + React Flow. Consumes REST APIs; never fabricates detection results, dashboard metrics, or TOC execution traces.
- **Backend (`backend/`, Person 1)**: FastAPI + Pydantic v2 + SQLAlchemy 2.0 + Alembic + PostgreSQL. Authoritative source of truth for authentication, file validation/parsing, detection logic, TOC simulation, persistence, and PDF report generation.

```text
[React Frontend (Person 2)]
        │  HTTPS / JSON + Bearer JWT
        ▼
[FastAPI Backend (/api/v1) (Person 1)]
   ├── Auth & Security (bcrypt + JWT, ownership enforcement)
   ├── Upload & Log Parser (.txt, .log, .csv)
   ├── Detection Engine (Regex rules + IP validation + Contextual thresholds)
   ├── TOC Engine (DFA/NFA simulation + ordered execution trace)
   ├── Dashboard / Alerts / Log Explorer / PDF Reports
        │
        ▼
[PostgreSQL Database (SQLAlchemy + Alembic)]
```

---

## 2. Database Entities (`backend/app/models/`)

All private records are scoped by `user_id` ownership and enforced at query time.

1. **`users`**: Account identity, email, username, bcrypt password hash, role, active flag, timestamps.
2. **`uploaded_files`**: Server-generated `stored_filename`, original filename, extension, size, SHA-256 hash, `is_demo_sample` flag, owner `user_id`.
3. **`analyses`**: Links an uploaded file to processing status (`pending`, `processing`, `completed`, `failed`), line counts, alert count, timestamps, and `user_id`.
4. **`log_entries`**: Preserves `line_number`, `raw_line`, parsed timestamp, `source_ip`, username, event type, HTTP fields, and normalized JSON per analysis.
5. **`detection_rules`**: Rule catalog (`rule_code`, name, category, pattern/logic description, default severity, explanation template, `is_contextual`).
6. **`alerts`**: Persisted findings linked to `analysis_id`, `log_entry_id`, `rule_id`, severity, confidence (`suspicious`, `high_confidence`, `informational`), review `status` (`open`, `reviewed`, `resolved`, `false_positive`), `matched_line`, and explanation.
7. **`investigation_notes`**: Analyst notes attached to an alert with author ownership (`user_id`).

---

## 3. Security & Privacy Boundaries

- Passwords hashed with `bcrypt` (never stored or logged in plaintext).
- Stateless Bearer JWT authentication (`HS256`, configurable expiry); every private endpoint validates the token and checks record `user_id == current_user.id`.
- Uploads validated by extension, size limit, non-empty content, and safe server-side UUID filenames to prevent path traversal.
- Structured JSON error responses never expose Python tracebacks, database credentials, or secrets.
- Analyzes uploaded static log files only; no external network scanning or offensive capabilities.
