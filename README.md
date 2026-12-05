# CyberTrace — Cybersecurity Log Pattern Detector

CyberTrace is a full-stack cybersecurity log analysis and Theory of Computation (TOC) demonstration platform. Analysts register and log in, upload log files (`.txt`, `.log`, `.csv`), run pattern and contextual detections, investigate persisted alerts and original log lines, explore educational DFA/NFA pattern recognition in the TOC Automata Lab, and export PDF incident reports.

> **Disclaimer**: Sample/demo logs in `sample-data/` are clearly labeled for testing and academic demonstration. Findings on sample logs must never be presented as real security incidents.

---

## Repository Structure

```text
CyberTrace/
├── backend/                # FastAPI, SQLAlchemy, Alembic, Detection Engine, TOC Automata, pytest (Person 1)
│   ├── app/
│   │   ├── automata/       # DFA/NFA engine and trace generator
│   │   ├── detection_rules/# Regex & contextual log detection modules
│   │   ├── models/         # SQLAlchemy ORM models
│   │   ├── routes/         # Versioned API endpoints (/api/v1)
│   │   ├── schemas/        # Pydantic request/response contracts
│   │   ├── services/       # Business logic services
│   │   ├── utils/          # Security, JWT, password hashing, helpers
│   │   ├── config.py       # Environment-driven configuration
│   │   ├── database.py     # Engine, session factory, Base
│   │   └── main.py         # FastAPI app entrypoint & /health
│   ├── alembic/            # Database schema migrations
│   ├── tests/              # pytest test suite
│   ├── .env.example        # Safe template (copy to .env locally)
│   └── requirements.txt
├── frontend/               # React + Vite + TypeScript UI & TOC Lab (Person 2)
├── docs/                   # Shared contracts & architecture decisions
│   ├── architecture.md
│   ├── api-contract.md
│   └── toc-design.md
├── sample-data/            # Clearly labeled demo/sample log files
├── docker-compose.yml      # Local PostgreSQL 16 database for development
└── README.md
```

---

## Branch Workflow

- `main`: Stable, deployment-ready integrated code.
- `integration`: Shared branch where backend and frontend PRs are combined and tested.
- `backend-dev`: Person 1 integration/working branch (feature branches e.g. `feat/auth-api`, `feat/dfa-engine` branch off `integration`).
- `frontend-dev`: Person 2 integration/working branch.

Never commit `.env`, database credentials, JWT secrets, or private log files.

---

## Backend Setup (Person 1)

### 1. Create and activate a Python virtual environment

Windows (PowerShell):
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

macOS / Linux:
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Configure environment variables

```powershell
Copy-Item .env.example .env
```

Update `backend/.env` with your local `DATABASE_URL` and a strong `JWT_SECRET_KEY`.

### 3. Start PostgreSQL and run Alembic migrations

If using Docker for local PostgreSQL:
```powershell
# From repository root
docker compose up -d postgres
```

Run migrations from `backend/`:
```powershell
alembic upgrade head
```

### 4. Run the FastAPI server

From `backend/`:
```powershell
uvicorn app.main:app --reload --port 8000
```

- Health check: `http://127.0.0.1:8000/health`
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`

### 5. Run backend tests

From `backend/`:
```powershell
pytest
```
