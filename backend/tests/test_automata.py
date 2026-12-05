"""TOC Automata (DFA and NFA) simulation and metadata API tests."""

from fastapi.testclient import TestClient


def test_list_and_get_automata_patterns(client: TestClient) -> None:
    resp = client.get("/api/v1/automata/patterns")
    assert resp.status_code == 200
    patterns = resp.json()
    ids = {p["pattern_id"] for p in patterns}
    assert {"failed-login-demo", "suspicious-url-demo", "sqli-or-nfa-demo"}.issubset(ids)
    assert all("academic_distinction" in p for p in patterns)

    single = client.get("/api/v1/automata/patterns/failed-login-demo")
    assert single.status_code == 200
    assert single.json()["initial_state"] == "q0"
    assert single.json()["accepting_states"] == ["q12"]

    missing = client.get("/api/v1/automata/patterns/unknown-pattern")
    assert missing.status_code == 404


def test_dfa_failed_login_accept_reject_empty_and_overlapping_prefix(
    client: TestClient,
) -> None:
    # Standard positive match
    pos = client.post(
        "/api/v1/automata/simulate",
        json={"pattern_id": "failed-login-demo", "input": "user Failed Login"},
    )
    assert pos.status_code == 200
    pos_body = pos.json()
    assert pos_body["accepted"] is True
    assert pos_body["final_state"] == "q12"
    assert len(pos_body["execution_trace"]) == len("user Failed Login")

    # Overlapping prefix boundary case (KMP fallback): "ffailed login"
    overlap = client.post(
        "/api/v1/automata/simulate",
        json={"pattern_id": "failed-login-demo", "input": "ffailed login"},
    )
    assert overlap.status_code == 200
    assert overlap.json()["accepted"] is True

    # Negative mismatch
    neg = client.post(
        "/api/v1/automata/simulate",
        json={"pattern_id": "failed-login-demo", "input": "user login succeeded"},
    )
    assert neg.status_code == 200
    assert neg.json()["accepted"] is False
    assert neg.json()["final_state"] != "q12"

    # Empty input boundary
    empty = client.post(
        "/api/v1/automata/simulate",
        json={"pattern_id": "failed-login-demo", "input": ""},
    )
    assert empty.status_code == 200
    assert empty.json()["accepted"] is False
    assert empty.json()["final_state"] == "q0"
    assert empty.json()["execution_trace"] == []


def test_dfa_suspicious_url_and_nfa_epsilon_transitions(client: TestClient) -> None:
    url_pos = client.post(
        "/api/v1/automata/simulate",
        json={"pattern_id": "suspicious-url-demo", "input": "GET /../../etc/passwd"},
    )
    assert url_pos.status_code == 200
    assert url_pos.json()["accepted"] is True

    nfa_pos = client.post(
        "/api/v1/automata/simulate",
        json={"pattern_id": "sqli-or-nfa-demo", "input": "q=1 UNION select"},
    )
    assert nfa_pos.status_code == 200
    nfa_body = nfa_pos.json()
    assert nfa_body["automaton_type"] == "NFA"
    assert nfa_body["accepted"] is True
    assert len(nfa_body["final_active_states"]) >= 2

    nfa_neg = client.post(
        "/api/v1/automata/simulate",
        json={"pattern_id": "sqli-or-nfa-demo", "input": "q=normal search"},
    )
    assert nfa_neg.status_code == 200
    assert nfa_neg.json()["accepted"] is False


def test_simulation_rejects_oversized_input(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/automata/simulate",
        json={"pattern_id": "failed-login-demo", "input": "a" * 300},
    )
    assert resp.status_code == 422
