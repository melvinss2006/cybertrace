"""Registry of CyberTrace educational DFA and NFA patterns."""

from typing import Any, Union

from fastapi import status

from app.automata.dfa import SubstringDFA
from app.automata.nfa import BranchingSubstringNFA
from app.utils.errors import AppError

AutomatonModel = Union[SubstringDFA, BranchingSubstringNFA]

ACADEMIC_DISTINCTION = (
    "A DFA or NFA recognizes a fixed regular language (such as the substring "
    "'failed login' or '../'). Production CyberTrace detection combines regex "
    "matching, IP validation, and contextual aggregation (e.g., counting >=5 "
    "failed logins from the same IP within 300s), which requires stateful "
    "counting beyond finite-memory automata."
)

_PATTERNS: dict[str, AutomatonModel] = {
    "failed-login-demo": SubstringDFA(
        pattern_id="failed-login-demo",
        name="Failed Login Substring Recognizer (DFA)",
        target_phrase="failed login",
        equivalent_regex=r".*failed login.*",
        description=(
            "Deterministic Finite Automaton that accepts log strings containing "
            "the contiguous substring 'failed login'."
        ),
        educational_note=(
            "Models single-line authentication failure phrase recognition. "
            "Contextual brute-force detection (multiple failures from one IP over "
            "time) is handled separately by the Python detection engine."
        ),
        sample_positive=[
            "user bob failed login from 203.0.113.42",
            "ffailed login attempt",
        ],
        sample_negative=[
            "user alice login succeeded",
            "failed attempt without keyword",
            "",
        ],
    ),
    "suspicious-url-demo": SubstringDFA(
        pattern_id="suspicious-url-demo",
        name="Directory Traversal Marker Recognizer (DFA)",
        target_phrase="../",
        equivalent_regex=r".*\.\./.*",
        description=(
            "Deterministic Finite Automaton that accepts request strings containing "
            "the path-traversal sequence '../'."
        ),
        educational_note=(
            "Demonstrates how a small 4-state DFA detects a literal traversal marker. "
            "Production URL rules also inspect URL-encoded variants (%2e%2e/) and HTTP context."
        ),
        sample_positive=[
            "GET /../../etc/passwd 403",
            "../secret",
        ],
        sample_negative=[
            "GET /api/v1/health 200",
            "GET /static/app.js",
        ],
    ),
    "sqli-or-nfa-demo": BranchingSubstringNFA(
        pattern_id="sqli-or-nfa-demo",
        name="SQLi Keyword Branch Recognizer (NFA with ε-transitions)",
        branches=("or 1=1", "union"),
        equivalent_regex=r".*(or 1=1|union).*",
        description=(
            "Nondeterministic Finite Automaton using epsilon (ε) transitions from q0 "
            "to recognize either 'or 1=1' or 'union' anywhere in the input."
        ),
        educational_note=(
            "Shows how an NFA tracks a set of active states simultaneously across "
            "epsilon branches, unlike a DFA which occupies exactly one state at a time."
        ),
        sample_positive=[
            "GET /search?q=1 or 1=1--",
            "GET /items?id=1 union select null",
        ],
        sample_negative=[
            "GET /search?q=cybertrace",
            "normal order inquiry",
        ],
    ),
}


def serialize_pattern_metadata(automaton: AutomatonModel) -> dict[str, Any]:
    """Serialize an automaton's graph structure and educational metadata."""
    examples = [
        {"label": f"Match example {i + 1}", "input": sample}
        for i, sample in enumerate(automaton.sample_positive)
    ] + [
        {"label": f"Non-match example {i + 1}", "input": sample}
        for i, sample in enumerate(automaton.sample_negative)
    ]
    transitions = [
        {
            **t,
            "from": t["from_state"],
            "to": t["to_state"],
        }
        for t in automaton.transitions_metadata()
    ]
    return {
        "id": automaton.pattern_id,
        "pattern_id": automaton.pattern_id,
        "name": automaton.name,
        "pattern_name": automaton.name,
        "automaton_type": automaton.automaton_type,
        "regex": automaton.equivalent_regex,
        "equivalent_regex": automaton.equivalent_regex,
        "description": automaton.description,
        "educational_note": automaton.educational_note,
        "academic_distinction": ACADEMIC_DISTINCTION,
        "alphabet": automaton.alphabet,
        "input_policy": automaton.alphabet_policy,
        "alphabet_policy": automaton.alphabet_policy,
        "initial_state": automaton.initial_state,
        "accepting_states": automaton.accepting_states,
        "states": automaton.states_metadata(),
        "transitions": transitions,
        "sample_positive": automaton.sample_positive,
        "sample_negative": automaton.sample_negative,
        "examples": examples,
    }


def list_patterns() -> list[dict[str, Any]]:
    """Return metadata for all registered educational automata."""
    return [serialize_pattern_metadata(model) for model in _PATTERNS.values()]


def get_pattern(pattern_id: str) -> AutomatonModel:
    """Look up a registered automaton by pattern_id or raise 404."""
    model = _PATTERNS.get(pattern_id)
    if model is None:
        raise AppError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="pattern_not_found",
            message=f"Unknown automaton pattern_id '{pattern_id}'.",
        )
    return model


def simulate_pattern(pattern_id: str, input_text: str) -> dict[str, Any]:
    """Run an authoritative backend simulation for the requested pattern_id."""
    model = get_pattern(pattern_id)
    metadata = serialize_pattern_metadata(model)
    sim_result = model.simulate(input_text)
    return {
        **metadata,
        "input": input_text,
        **sim_result,
    }
