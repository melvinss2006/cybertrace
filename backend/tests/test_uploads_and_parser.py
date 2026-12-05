"""Upload validation, safe storage, parsing, and ownership isolation tests."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import get_settings
from tests.conftest import register_user_and_headers

SAMPLE_LOG = "\n".join(
    [
        "2026-12-01T08:10:02Z INFO auth service: user alice login succeeded from 10.0.0.15",
        "2026-12-01T08:11:14Z WARN auth service: user bob failed login from 203.0.113.42",
        "2026-12-01T08:16:40Z WARN web gateway: 192.0.2.88 GET /search?q=1%20OR%201=1-- 400",
    ]
)


def test_upload_log_file_parses_and_persists_with_demo_flag(client: TestClient) -> None:
    headers = register_user_and_headers(client)
    resp = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("sample_auth_demo.log", SAMPLE_LOG.encode("utf-8"), "text/plain")},
        data={"is_demo_sample": "true"},
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["uploaded_file"]["original_filename"] == "sample_auth_demo.log"
    assert body["uploaded_file"]["is_demo_sample"] is True
    assert body["analysis"]["status"] == "completed"
    assert body["analysis"]["total_lines"] == 3
    assert body["analysis"]["parsed_lines"] == 3
    assert body["analysis"]["alert_count"] == 2

    analysis_id = body["analysis"]["id"]
    logs_resp = client.get(f"/api/v1/analyses/{analysis_id}/logs", headers=headers)
    assert logs_resp.status_code == 200
    logs = logs_resp.json()["items"]
    assert len(logs) == 3
    assert logs[0]["line_number"] == 1
    assert logs[0]["source_ip"] == "10.0.0.15"
    assert logs[0]["username"] == "alice"
    assert logs[1]["event_type"] == "login_failure"
    assert len(logs[1]["alert_ids"]) == 1
    assert logs[2]["http_method"] == "GET"
    assert logs[2]["status_code"] == 400


def test_upload_csv_and_txt_formats(client: TestClient) -> None:
    headers = register_user_and_headers(client)
    csv_data = (
        "timestamp,source_ip,username,message\n"
        "2026-12-01T09:00:00Z,198.51.100.7,carol,user carol failed login\n"
        "2026-12-01T09:01:00Z,198.51.100.8,dave,login succeeded\n"
    )
    csv_resp = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("events.csv", csv_data.encode("utf-8"), "text/csv")},
    )
    assert csv_resp.status_code == 201
    assert csv_resp.json()["analysis"]["parsed_lines"] == 2
    assert csv_resp.json()["analysis"]["alert_count"] == 1

    txt_resp = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("notes.txt", b"GET /../../../../etc/passwd 403\n", "text/plain")},
    )
    assert txt_resp.status_code == 201
    assert txt_resp.json()["analysis"]["alert_count"] == 1


def test_upload_rejects_invalid_empty_binary_and_oversized_files(
    client: TestClient, monkeypatch
) -> None:
    headers = register_user_and_headers(client)

    bad_ext = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400
    assert bad_ext.json()["error"]["code"] == "invalid_file_type"

    empty = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("empty.log", b"", "text/plain")},
    )
    assert empty.status_code == 400
    assert empty.json()["error"]["code"] == "empty_file"

    whitespace = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("blank.log", b"   \n\t  \n", "text/plain")},
    )
    assert whitespace.status_code == 400
    assert whitespace.json()["error"]["code"] == "empty_file"

    binary = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("binary.log", b"\x89PNG\r\n\x1a\n\x00\x00", "text/plain")},
    )
    assert binary.status_code == 400
    assert binary.json()["error"]["code"] == "invalid_file_content"

    monkeypatch.setenv("MAX_UPLOAD_SIZE_BYTES", "20")
    get_settings.cache_clear()
    oversized = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("big.log", b"A" * 50, "text/plain")},
    )
    assert oversized.status_code == 413
    assert oversized.json()["error"]["code"] == "file_too_large"


def test_upload_sanitizes_path_traversal_filename_and_enforces_ownership(
    client: TestClient,
) -> None:
    headers_a = register_user_and_headers(client, email="a@example.com", username="user_a")
    headers_b = register_user_and_headers(client, email="b@example.com", username="user_b")

    resp = client.post(
        "/api/v1/uploads",
        headers=headers_a,
        files={"file": ("../../etc/evil.log", b"2026-12-01T08:00:00Z INFO ok\n", "text/plain")},
    )
    assert resp.status_code == 201
    assert resp.json()["uploaded_file"]["original_filename"] == "evil.log"
    upload_dir = Path(get_settings().upload_dir).resolve()
    stored_files = list(upload_dir.iterdir())
    assert len(stored_files) == 1
    assert stored_files[0].parent == upload_dir

    analysis_id = resp.json()["analysis"]["id"]
    # User B cannot access User A's analysis or logs
    assert client.get(f"/api/v1/analyses/{analysis_id}", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/analyses/{analysis_id}/logs", headers=headers_b).status_code == 404
