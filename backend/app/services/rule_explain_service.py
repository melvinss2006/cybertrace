"""Rule catalog metadata, single-line rule testing, and 6-stage pipeline explanation."""

from typing import Optional
from urllib.parse import unquote

from fastapi import status
from sqlalchemy.orm import Session

from app.automata.registry import simulate_pattern
from app.detection_rules.engine import seed_detection_rules
from app.detection_rules.ip_validator import extract_ips_from_line, validate_ip
from app.detection_rules.rules import RULES_BY_CODE
from app.schemas.alerts_dashboard import (
    DetectionRuleResponse,
    PipelineExplainResponse,
    PipelineStageResponse,
    RuleMatchResultResponse,
    RuleTestResponse,
)
from app.services.parser_service import parse_text_line
from app.utils.errors import AppError

_RULE_EXTRAS: dict[str, dict[str, object]] = {
    "RULE-FAILED-LOGIN": {
        "example": "2026-12-01T08:11:14Z WARN auth service: user bob failed login from 203.0.113.42",
        "rule_type": "regex",
        "uses_automaton": True,
        "automaton_pattern_id": "failed-login-demo",
    },
    "RULE-SQL-INJECTION": {
        "example": "2026-12-01T08:16:40Z WARN web gateway: 192.0.2.88 GET /search?q=1%20OR%201=1-- 400",
        "rule_type": "regex",
        "uses_automaton": True,
        "automaton_pattern_id": "sqli-or-nfa-demo",
    },
    "RULE-SUSPICIOUS-URL": {
        "example": "2026-12-01T08:17:05Z WARN web gateway: 192.0.2.99 GET /../../../../etc/passwd 403",
        "rule_type": "regex",
        "uses_automaton": True,
        "automaton_pattern_id": "suspicious-url-demo",
    },
    "RULE-MALFORMED-IP": {
        "example": "2026-12-01T08:18:00Z WARN auth service: login attempt from 999.999.1.1",
        "rule_type": "validation",
        "uses_automaton": False,
        "automaton_pattern_id": None,
    },
    "RULE-REPEATED-FAILURES": {
        "example": "2026-12-01T08:11:45Z WARN auth service: user bob failed login from 203.0.113.42",
        "rule_type": "contextual",
        "uses_automaton": False,
        "automaton_pattern_id": None,
    },
    "RULE-BRUTE-FORCE": {
        "example": "2026-12-01T08:12:18Z WARN auth service: user root failed login from 203.0.113.42",
        "rule_type": "contextual",
        "uses_automaton": False,
        "automaton_pattern_id": None,
    },
}


def get_detection_rules_catalog(db: Session) -> list[DetectionRuleResponse]:
    """Return seeded detection rules enriched with TOC automaton mapping metadata."""
    rules_map = seed_detection_rules(db)
    db.commit()
    result: list[DetectionRuleResponse] = []
    for rule in sorted(rules_map.values(), key=lambda r: r.id):
        extras = _RULE_EXTRAS.get(rule.rule_code, {})
        result.append(
            DetectionRuleResponse(
                id=rule.rule_code,
                rule_code=rule.rule_code,
                name=rule.name,
                regex=rule.pattern_or_logic,
                description=rule.description,
                category=rule.category,
                severity=rule.default_severity,
                default_severity=rule.default_severity,
                example=extras.get("example"),  # type: ignore[arg-type]
                rule_type=str(extras.get("rule_type", "contextual" if rule.is_contextual else "regex")),
                uses_automaton=bool(extras.get("uses_automaton", False)),
                automaton_pattern_id=extras.get("automaton_pattern_id"),  # type: ignore[arg-type]
                is_contextual=rule.is_contextual,
                is_active=rule.is_active,
            )
        )
    return result


def _evaluate_single_rule(text: str, rule_code: str) -> RuleMatchResultResponse:
    """Evaluate a single rule against raw text and return span/explanation."""
    rule_def = RULES_BY_CODE.get(rule_code)
    if rule_def is None:
        raise AppError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="rule_not_found",
            message=f"Unknown rule '{rule_code}'.",
        )

    if rule_code == "RULE-MALFORMED-IP":
        _, bad_ips = extract_ips_from_line(text)
        if bad_ips:
            first_bad = bad_ips[0]
            start = text.find(first_bad)
            span = (start, start + len(first_bad)) if start >= 0 else None
            return RuleMatchResultResponse(
                rule_id=rule_code,
                rule_name=rule_def.name,
                matched=True,
                span=span,
                matched_text=first_bad,
                explanation=rule_def.explanation_template.format(bad_ips=", ".join(bad_ips)),
            )
        return RuleMatchResultResponse(
            rule_id=rule_code,
            rule_name=rule_def.name,
            matched=False,
            explanation="No malformed IP tokens found in this line.",
        )

    if rule_def.is_contextual or rule_def.compiled_regex is None:
        return RuleMatchResultResponse(
            rule_id=rule_code,
            rule_name=rule_def.name,
            matched=False,
            explanation=(
                "Contextual rule: requires aggregating multiple log events by IP and "
                "timestamp across an uploaded file."
            ),
        )

    raw_match = rule_def.compiled_regex.search(text)
    if raw_match:
        return RuleMatchResultResponse(
            rule_id=rule_code,
            rule_name=rule_def.name,
            matched=True,
            span=(raw_match.start(), raw_match.end()),
            matched_text=raw_match.group(0),
            explanation=rule_def.explanation_template,
        )

    decoded = unquote(text)
    decoded_match = rule_def.compiled_regex.search(decoded)
    if decoded_match:
        return RuleMatchResultResponse(
            rule_id=rule_code,
            rule_name=rule_def.name,
            matched=True,
            span=None,
            matched_text=decoded_match.group(0),
            explanation=f"{rule_def.explanation_template} (Matched after URL-decoding.)",
        )

    return RuleMatchResultResponse(
        rule_id=rule_code,
        rule_name=rule_def.name,
        matched=False,
        explanation="Pattern did not match this log line.",
    )


def test_rules_against_text(text: str, rule_id: Optional[str] = None) -> RuleTestResponse:
    """Evaluate one or all rules against sample input text."""
    if rule_id:
        return RuleTestResponse(results=[_evaluate_single_rule(text, rule_id)])

    results = [_evaluate_single_rule(text, code) for code in RULES_BY_CODE]
    return RuleTestResponse(results=results)


def explain_detection_pipeline(
    text: str, rule_id: Optional[str] = None
) -> PipelineExplainResponse:
    """Run and explain all 6 CyberTrace stages for a single log line."""
    if rule_id and rule_id not in RULES_BY_CODE:
        raise AppError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="rule_not_found",
            message=f"Unknown rule '{rule_id}'.",
        )

    parsed = parse_text_line(1, text)
    ip_detail = (
        f"IP {parsed.source_ip} ({validate_ip(parsed.source_ip).classification})"
        if parsed.source_ip
        else "No valid IP extracted"
    )
    decoded = unquote(text)
    prep_detail = (
        f"Normalized event={parsed.event_type}; {ip_detail}"
        + ("; URL-decoded variant inspected" if decoded != text else "")
    )

    candidate_codes = (
        [rule_id]
        if rule_id
        else [
            "RULE-SQL-INJECTION",
            "RULE-SUSPICIOUS-URL",
            "RULE-FAILED-LOGIN",
            "RULE-MALFORMED-IP",
        ]
    )

    matched_rule_code: Optional[str] = None
    matched_result: Optional[RuleMatchResultResponse] = None
    for code in candidate_codes:
        res = _evaluate_single_rule(text, code)
        if res.matched:
            matched_rule_code = code
            matched_result = res
            break

    chosen_code = matched_rule_code or rule_id
    extras = _RULE_EXTRAS.get(chosen_code, {}) if chosen_code else {}
    uses_automaton = bool(extras.get("uses_automaton", False))
    automaton_pattern_id = extras.get("automaton_pattern_id")

    # Stage 3: Regex / single-line rule stage
    regex_matched = matched_result is not None
    regex_detail = (
        f"Matched {matched_result.rule_name} ({matched_rule_code})."
        if matched_result
        else "No single-line regex or IP format rule matched."
    )

    # Stage 4: Automaton stage (applied only when a pattern maps to an educational DFA/NFA)
    automaton_applied = bool(uses_automaton and automaton_pattern_id)
    automaton_matched: Optional[bool] = None
    automaton_detail = "Not applicable — this rule uses regex/validation or contextual logic rather than an educational DFA."
    if automaton_applied and isinstance(automaton_pattern_id, str):
        sim = simulate_pattern(automaton_pattern_id, text[:256])
        automaton_matched = bool(sim["accepted"])
        automaton_detail = (
            f"{sim['automaton_type']} '{automaton_pattern_id}' ended in {sim['final_state']} "
            f"({'ACCEPTED' if automaton_matched else 'REJECTED'})."
        )

    # Stage 5: Contextual aggregation stage
    is_contextual_selected = bool(chosen_code and RULES_BY_CODE[chosen_code].is_contextual)
    contextual_detail = (
        "Single-line preview cannot evaluate multi-event thresholds; full log uploads "
        "aggregate failed logins per IP within a 300s sliding window."
        if not is_contextual_selected
        else "Selected contextual rule requires >=3 or >=5 failed logins from one IP within 300s across an uploaded file."
    )

    flagged = regex_matched or bool(automaton_matched)
    flagged_by = "regex" if regex_matched else ("automaton" if automaton_matched else None)
    rule_name = RULES_BY_CODE[chosen_code].name if chosen_code else None
    explanation = (
        matched_result.explanation
        if matched_result
        else (
            "No suspicious pattern was flagged on this single line."
            if not is_contextual_selected
            else contextual_detail
        )
    )

    stages = [
        PipelineStageResponse(
            key="input",
            label="1. Raw Input",
            applied=True,
            matched=None,
            detail=f"{len(text)} characters received.",
        ),
        PipelineStageResponse(
            key="preprocessing",
            label="2. Normalization",
            applied=True,
            matched=None,
            detail=prep_detail,
        ),
        PipelineStageResponse(
            key="regex",
            label="3. Regex / Line Rules",
            applied=not is_contextual_selected,
            matched=regex_matched if not is_contextual_selected else None,
            detail=regex_detail,
        ),
        PipelineStageResponse(
            key="automaton",
            label="4. Finite Automaton",
            applied=automaton_applied,
            matched=automaton_matched,
            detail=automaton_detail,
        ),
        PipelineStageResponse(
            key="contextual",
            label="5. Contextual Window",
            applied=is_contextual_selected,
            matched=False if is_contextual_selected else None,
            detail=contextual_detail,
        ),
        PipelineStageResponse(
            key="result",
            label="6. Final Decision",
            applied=True,
            matched=flagged,
            detail="Flagged for analyst review (suspicious pattern)." if flagged else "No alert raised.",
        ),
    ]

    return PipelineExplainResponse(
        input=text,
        stages=stages,
        flagged=flagged,
        flagged_by=flagged_by,
        rule_id=chosen_code,
        rule_name=rule_name,
        uses_automaton=uses_automaton,
        automaton_pattern_id=automaton_pattern_id if isinstance(automaton_pattern_id, str) else None,
        explanation=explanation,
    )
