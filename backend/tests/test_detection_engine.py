"""Unit and API tests for detection rules, contextual thresholds, and IP validation."""

from fastapi.testclient import TestClient

from app.detection_rules.ip_validator import validate_ip
from tests.conftest import register_user_and_headers


def test_ip_validator_ipv4_ipv6_and_invalid() -> None:
    pub = validate_ip("203.0.113.42")
    assert pub.is_valid and pub.version == 4

    priv = validate_ip("10.0.0.5")
    assert priv.is_valid and priv.classification == "private"

    loop = validate_ip("127.0.0.1")
    assert loop.is_valid and loop.classification == "loopback"

    v6 = validate_ip("2001:db8::1")
    assert v6.is_valid and v6.version == 6

    bad = validate_ip("999.999.1.1")
    assert not bad.is_valid and bad.classification == "invalid"


def test_contextual_repeated_failures_vs_brute_force_and_time_window(
    client: TestClient,
) -> None:
    headers = register_user_and_headers(client)

    # 3 failures within 300s -> triggers RULE-REPEATED-FAILURES (not brute force)
    repeated_log = "\n".join(
        [
            "2026-12-01T08:00:00Z WARN auth: user alice failed login from 203.0.113.10",
            "2026-12-01T08:00:30Z WARN auth: user alice failed login from 203.0.113.10",
            "2026-12-01T08:01:00Z WARN auth: user bob failed login from 203.0.113.10",
        ]
    )
    resp1 = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("repeated.log", repeated_log.encode(), "text/plain")},
    )
    assert resp1.status_code == 201
    a1_id = resp1.json()["analysis"]["id"]
    alerts1 = client.get(f"/api/v1/alerts?analysis_id={a1_id}", headers=headers).json()["items"]
    codes1 = [a["rule_code"] for a in alerts1]
    assert codes1.count("RULE-FAILED-LOGIN") == 3
    assert "RULE-REPEATED-FAILURES" in codes1
    assert "RULE-BRUTE-FORCE" not in codes1

    # 3 failures spaced 10 minutes apart -> NO contextual repeated-failure alert
    spaced_log = "\n".join(
        [
            "2026-12-01T08:00:00Z WARN auth: user alice failed login from 203.0.113.20",
            "2026-12-01T08:10:00Z WARN auth: user alice failed login from 203.0.113.20",
            "2026-12-01T08:20:00Z WARN auth: user alice failed login from 203.0.113.20",
        ]
    )
    resp2 = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("spaced.log", spaced_log.encode(), "text/plain")},
    )
    a2_id = resp2.json()["analysis"]["id"]
    alerts2 = client.get(f"/api/v1/alerts?analysis_id={a2_id}", headers=headers).json()["items"]
    codes2 = [a["rule_code"] for a in alerts2]
    assert "RULE-REPEATED-FAILURES" not in codes2
    assert "RULE-BRUTE-FORCE" not in codes2

    # 5 failures within 300s -> triggers RULE-BRUTE-FORCE
    brute_log = "\n".join(
        [
            "2026-12-01T08:11:10Z WARN auth: user bob failed login from 203.0.113.42",
            "2026-12-01T08:11:20Z WARN auth: user bob failed login from 203.0.113.42",
            "2026-12-01T08:11:30Z WARN auth: user admin failed login from 203.0.113.42",
            "2026-12-01T08:11:40Z WARN auth: user root failed login from 203.0.113.42",
            "2026-12-01T08:11:50Z WARN auth: user test failed login from 203.0.113.42",
        ]
    )
    resp3 = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("brute.log", brute_log.encode(), "text/plain")},
    )
    a3_id = resp3.json()["analysis"]["id"]
    alerts3 = client.get(f"/api/v1/alerts?analysis_id={a3_id}", headers=headers).json()["items"]
    codes3 = [a["rule_code"] for a in alerts3]
    assert "RULE-BRUTE-FORCE" in codes3


def test_sqli_suspicious_url_malformed_ip_and_negative_benign_lines(
    client: TestClient,
) -> None:
    headers = register_user_and_headers(client)
    log_data = "\n".join(
        [
            "2026-12-01T10:00:00Z INFO web: 198.51.100.10 GET /api/v1/health 200",
            "2026-12-01T10:01:00Z WARN web: 192.0.2.88 GET /search?q=1%20OR%201=1-- 400",
            "2026-12-01T10:02:00Z WARN web: 192.0.2.88 GET /items?id=1%20UNION%20SELECT%20password 400",
            "2026-12-01T10:03:00Z WARN web: 192.0.2.99 GET /../../etc/passwd 403",
            "2026-12-01T10:04:00Z WARN auth: login attempt from 999.999.1.1",
        ]
    )
    resp = client.post(
        "/api/v1/uploads",
        headers=headers,
        files={"file": ("probes.log", log_data.encode(), "text/plain")},
    )
    assert resp.status_code == 201
    analysis_id = resp.json()["analysis"]["id"]
    alerts = client.get(f"/api/v1/alerts?analysis_id={analysis_id}", headers=headers).json()["items"]
    codes = [a["rule_code"] for a in alerts]
    assert codes.count("RULE-SQL-INJECTION") == 2
    assert "RULE-SUSPICIOUS-URL" in codes
    assert "RULE-MALFORMED-IP" in codes
    # Benign line 1 should not trigger any alert
    assert all(a["line_number"] != 1 for a in alerts)
