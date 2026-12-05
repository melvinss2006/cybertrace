# CyberTrace — Backend Deployment & Handoff Guide (Person 1 → Person 2)

## 1. Local & Production Environment Variables

Configure these environment variables on your hosting platform (e.g., Render, Railway, Fly.io, or Docker) — **never commit `.env` or secrets**:

| Variable | Description | Example / Requirement |
| --- | --- | --- |
| `ENVIRONMENT` | Runtime mode | `production` (enforces non-dev `JWT_SECRET_KEY`) |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql+psycopg://user:pass@host:5432/cybertrace_db` |
| `JWT_SECRET_KEY` | Signing secret for HS256 JWTs | 32+ random characters |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT lifetime in minutes | `60` |
| `CORS_ORIGINS` | Comma-separated frontend URLs | `https://cybertrace.vercel.app` |
| `UPLOAD_DIR` | Writable directory for uploaded logs | `/app/uploads` |
| `MAX_UPLOAD_SIZE_BYTES` | Upload size limit in bytes | `5242880` (5 MiB) |
| `ALLOWED_UPLOAD_EXTENSIONS` | Allowed log extensions | `.txt,.log,.csv` |
| `REPEATED_FAILURE_THRESHOLD` | Failed logins per IP for medium alert | `3` |
| `BRUTE_FORCE_THRESHOLD` | Failed logins per IP for high alert | `5` |
| `FAILURE_WINDOW_SECONDS` | Sliding window for contextual rules | `300` |
| `RATE_LIMIT_ENABLED` | Enable auth/upload rate limiting | `true` |

---

## 2. Database Initialization & Migrations

1. Provision a PostgreSQL 16 database.
2. From `backend/`, run Alembic migrations:
   ```bash
   alembic upgrade head
   ```
3. Start the API server:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
   *(Or use `backend/Dockerfile`, which runs `alembic upgrade head` automatically before starting Uvicorn.)*

---

## 3. Verification & Handoff URLs for Person 2

- **Health Check**: `GET <API_BASE_URL>/health` → expects `{"status": "ok", "database": "connected"}`
- **Swagger / OpenAPI Docs**: `<API_BASE_URL>/docs`
- **OpenAPI JSON**: `<API_BASE_URL>/openapi.json`
- **Demo Sample Log**: `sample-data/sample_auth_demo.log` — pass `is_demo_sample=true` when uploading via `POST /api/v1/uploads` so the UI and PDF report clearly label findings as demo data.

---

## 4. Known Limitations (Documented for Review & Demo)

1. **In-memory rate limiting**: `SlidingWindowRateLimiter` stores per-IP hit windows in process memory; in multi-worker/multi-replica deployments, place a shared Redis rate limiter or reverse-proxy limit in front.
2. **Synchronous upload parsing**: Files up to 5 MiB are parsed and analyzed synchronously during `POST /api/v1/uploads`, transitioning `status` through `processing` → `completed` (or `failed`). Larger multi-hundred-MB logs would need an async worker queue.
3. **Stateless JWT logout**: `POST /api/v1/auth/logout` instructs the client to discard the token; server-side token revocation blocklisting is not enabled by default.
4. **CSV column heuristics**: `.csv` uploads map common timestamp/IP/username/message column aliases and always preserve the raw row line and all columns in `normalized_data`.
5. **Educational TOC scope**: The automata lab intentionally models simplified regular patterns (`failed-login-demo` DFA, `suspicious-url-demo` DFA, `sqli-or-nfa-demo` NFA). Contextual time-window aggregation is implemented in the Python detection engine, not in finite automata.
