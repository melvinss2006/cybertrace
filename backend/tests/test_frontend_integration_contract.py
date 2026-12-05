"""Integration tests verifying every endpoint & payload expected by the React frontend."""

from fastapi.testclient import TestClient

SAMPLE_LOG = "\n".join(
    [
        "2026-12-01T08:10:02Z INFO auth service: user alice login succeeded from 10.0.0.15",
        "2026-12-01T08:11:14Z WARN auth service: user bob failed login from 203.0.113.42",
        "2026-12-01T08:16:40Z WARN web gateway: 192.0.2.88 GET /search?q=1%20OR%201=1-- 400",
    ]
)


def test_frontend_auth_upload_analysis_dashboard_alerts_logs_report_flow(
    client: TestClient,
) -> None:
    # 1. Register with email + password only (as AuthPage.tsx sends)
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": "fe_user@example.com", "password": "StrongPassword123!"},
    )
    assert reg.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "fe_user@example.com", "password": "StrongPassword123!"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    # 2. Upload -> {id, filename, size} then POST /analyses {file_id} -> GET /analyses/{id}
    up = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("demo.log", SAMPLE_LOG.encode(), "text/plain")},
    )
    assert up.status_code == 201
    up_body = up.json()
    assert up_body["filename"] == "demo.log"
    assert up_body["size"] > 0

    started = client.post(
        "/api/v1/analyses",
        headers=headers,
        json={"file_id": up_body["id"]},
    )
    assert started.status_code == 200
    a_body = started.json()
    assert a_body["status"] == "completed"
    assert a_body["progress"] == 100
    assert a_body["total_entries"] == 3
    assert a_body["suspicious_count"] == 2
    analysis_id = a_body["id"]

    polled = client.get(f"/api/v1/analyses/{analysis_id}", headers=headers)
    assert polled.status_code == 200
    assert polled.json()["filename"] == "demo.log"

    # 3. PDF report via frontend alias /analyses/{id}/report
    pdf = client.get(f"/api/v1/analyses/{analysis_id}/report", headers=headers)
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF-")

    # 4. Dashboard via /api/v1/dashboard
    dash = client.get("/api/v1/dashboard", headers=headers)
    assert dash.status_code == 200
    d_body = dash.json()
    assert d_body["total_files"] == 1
    assert d_body["total_entries"] == 3
    assert d_body["suspicious_entries"] == 2
    assert len(d_body["category_distribution"]) >= 1
    assert len(d_body["latest_alerts"]) == 2

    # 5. Alerts list, investigating status, and {note} payload
    alerts = client.get("/api/v1/alerts", headers=headers).json()["items"]
    alert_id = alerts[0]["id"]
    assert isinstance(alerts[0]["log_entry"], str)
    assert alerts[0]["rule_id"].startswith("RULE-")

    patch = client.patch(
        f"/api/v1/alerts/{alert_id}",
        headers=headers,
        json={"status": "investigating"},
    )
    assert patch.status_code == 200
    assert patch.json()["status"] == "investigating"

    note = client.post(
        f"/api/v1/alerts/{alert_id}/notes",
        headers=headers,
        json={"note": "Triage started from frontend drawer."},
    )
    assert note.status_code == 201
    assert note.json()["note"] == "Triage started from frontend drawer."

    # 6. Log explorer query contract
    logs = client.get(
        "/api/v1/logs",
        params={"page": 1, "page_size": 50, "suspicious": "true", "level": "WARN"},
        headers=headers,
    )
    assert logs.status_code == 200
    log_items = logs.json()["items"]
    assert len(log_items) == 2
    assert log_items[0]["suspicious"] is True
    assert isinstance(log_items[0]["raw"], str)
    assert len(log_items[0]["alerts"]) >= 1

    # 7. Rules, /rules/test, /detect/explain, and automata/{id}
    rules = client.get("/api/v1/rules", headers=headers)
    assert rules.status_code == 200
    assert any(r["uses_automaton"] is True for r in rules.json())

    tested = client.post(
        "/api/v1/rules/test",
        headers=headers,
        json={"text": "user bob failed login", "rule_id": "RULE-FAILED-LOGIN"},
    )
    assert tested.status_code == 200
    assert tested.json()["results"][0]["matched"] is True

    explained = client.post(
        "/api/v1/detect/explain",
        headers=headers,
        json={"text": "user bob failed login"},
    )
    assert explained.status_code == 200
    exp_body = explained.json()
    assert exp_body["flagged"] is True
    assert exp_body["automaton_pattern_id"] == "failed-login-demo"
    assert len(exp_body["stages"]) == 6

    defn = client.get("/api/v1/automata/failed-login-demo")
    assert defn.status_code == 200
    assert "from" in defn.json()["transitions"][0]
    assert "to" in defn.json()["transitions"][0]
    assert len(defn.json()["examples"]) >= 2
