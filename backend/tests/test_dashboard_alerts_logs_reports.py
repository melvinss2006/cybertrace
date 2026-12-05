"""Tests for DB-backed dashboard, alerts, notes, log explorer, PDF reports, and rate limits."""

from fastapi.testclient import TestClient

from tests.conftest import register_user_and_headers

DEMO_LOG = "\n".join(
    [
        "2026-12-01T08:10:02Z INFO auth: user alice login succeeded from 10.0.0.15",
        "2026-12-01T08:11:14Z WARN auth: user bob failed login from 203.0.113.42",
        "2026-12-01T08:11:29Z WARN auth: user bob failed login from 203.0.113.42",
        "2026-12-01T08:11:45Z WARN auth: user bob failed login from 203.0.113.42",
        "2026-12-01T08:16:40Z WARN web: 192.0.2.88 GET /search?q=1%20OR%201=1-- 400",
    ]
)


def test_dashboard_empty_and_populated_states(client: TestClient) -> None:
    headers = register_user_and_headers(client)

    empty_dash = client.get("/api/v1/dashboard/summary", headers=headers)
    assert empty_dash.status_code == 200
    empty_body = empty_dash.json()
    assert empty_body["total_uploads"] == 0
    assert empty_body["total_alerts"] == 0
    assert empty_body["severity_counts"] == {"low": 0, "medium": 0, "high": 0, "critical": 0}
    assert empty_body["recent_analyses"] == []

    upload_resp = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("demo.log", DEMO_LOG.encode(), "text/plain")},
        data={"is_demo_sample": "true"},
    )
    assert upload_resp.status_code == 201

    dash = client.get("/api/v1/dashboard/summary", headers=headers)
    assert dash.status_code == 200
    body = dash.json()
    assert body["total_uploads"] == 1
    assert body["total_analyses"] == 1
    assert body["completed_analyses"] == 1
    assert body["total_log_entries"] == 5
    assert body["total_alerts"] == 5  # 3 failed logins + 1 repeated failures + 1 SQLi
    assert body["open_alerts"] == 5
    assert body["severity_counts"]["high"] == 1
    assert body["severity_counts"]["medium"] == 1
    assert body["severity_counts"]["low"] == 3


def test_alerts_filter_review_notes_explorer_and_ownership(client: TestClient) -> None:
    headers_a = register_user_and_headers(client, email="a@example.com", username="user_a")
    headers_b = register_user_and_headers(client, email="b@example.com", username="user_b")

    upload = client.post(
        "/api/v1/uploads",
        headers=headers_a,
        files={"file": ("demo.log", DEMO_LOG.encode(), "text/plain")},
    )
    analysis_id = upload.json()["analysis"]["id"]

    # Filter alerts by severity
    high_alerts = client.get("/api/v1/alerts?severity=high", headers=headers_a).json()
    assert high_alerts["total"] == 1
    alert_id = high_alerts["items"][0]["id"]

    # Update alert status
    patch_resp = client.patch(
        f"/api/v1/alerts/{alert_id}",
        headers=headers_a,
        json={"status": "reviewed"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "reviewed"
    assert patch_resp.json()["reviewed_by"] is not None

    # Add, read, and delete investigation note
    note_resp = client.post(
        f"/api/v1/alerts/{alert_id}/notes",
        headers=headers_a,
        json={"content": "Verified query parameter triggered WAF rule."},
    )
    assert note_resp.status_code == 201
    note_id = note_resp.json()["id"]

    detail_resp = client.get(f"/api/v1/alerts/{alert_id}", headers=headers_a)
    assert detail_resp.status_code == 200
    assert detail_resp.json()["line_number"] == 5
    assert detail_resp.json()["log_entry_detail"]["line_number"] == 5
    assert isinstance(detail_resp.json()["log_entry"], str)
    assert len(detail_resp.json()["notes"]) == 1

    # Global log explorer search
    logs_resp = client.get(
        "/api/v1/logs",
        params={"analysis_id": analysis_id, "q": "1%20OR%201=1"},
        headers=headers_a,
    )
    assert logs_resp.status_code == 200
    assert logs_resp.json()["total"] == 1
    assert alert_id in logs_resp.json()["items"][0]["alert_ids"]

    # Cross-user ownership enforcement
    assert client.get(f"/api/v1/alerts/{alert_id}", headers=headers_b).status_code == 404
    assert (
        client.patch(
            f"/api/v1/alerts/{alert_id}", headers=headers_b, json={"status": "resolved"}
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/alerts/{alert_id}/notes",
            headers=headers_b,
            json={"content": "Unauthorized note"},
        ).status_code
        == 404
    )

    del_resp = client.delete(f"/api/v1/alerts/{alert_id}/notes/{note_id}", headers=headers_a)
    assert del_resp.status_code == 200


def test_pdf_report_generation_and_ownership(client: TestClient) -> None:
    headers_a = register_user_and_headers(client, email="pdf_a@example.com", username="pdf_a")
    headers_b = register_user_and_headers(client, email="pdf_b@example.com", username="pdf_b")

    upload = client.post(
        "/api/v1/uploads",
        headers=headers_a,
        files={"file": ("sample_auth_demo.log", DEMO_LOG.encode(), "text/plain")},
        data={"is_demo_sample": "true"},
    )
    analysis_id = upload.json()["analysis"]["id"]

    pdf_resp = client.get(f"/api/v1/reports/analyses/{analysis_id}/pdf", headers=headers_a)
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")
    assert len(pdf_resp.content) > 1000

    # User B cannot download User A's PDF report
    forbidden_pdf = client.get(
        f"/api/v1/reports/analyses/{analysis_id}/pdf", headers=headers_b
    )
    assert forbidden_pdf.status_code == 404


def test_auth_rate_limiting_returns_429(client: TestClient, monkeypatch) -> None:
    from app.config import get_settings

    monkeypatch.setenv("AUTH_RATE_LIMIT_REQUESTS", "2")
    monkeypatch.setenv("AUTH_RATE_LIMIT_WINDOW_SECONDS", "60")
    get_settings.cache_clear()

    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "Password123!"},
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "Password123!"},
        ).status_code
        == 401
    )
    third = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "Password123!"},
    )
    assert third.status_code == 429
    assert third.json()["error"]["code"] == "rate_limit_exceeded"
