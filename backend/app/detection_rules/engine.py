"""Detection engine executing regex, IP validation, and contextual rules."""

from collections import defaultdict
from datetime import datetime, timezone
from urllib.parse import unquote

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.detection_rules.ip_validator import extract_ips_from_line
from app.detection_rules.rules import (
    BUILTIN_RULES,
    RULES_BY_CODE,
    SINGLE_LINE_REGEX_RULES,
    RuleDefinition,
)
from app.models.alert import Alert
from app.models.analysis import Analysis
from app.models.detection_rule import DetectionRule
from app.models.log_entry import LogEntry


def seed_detection_rules(db: Session) -> dict[str, DetectionRule]:
    """Ensure built-in detection rules exist in the database and return by rule_code."""
    existing_rows = db.execute(select(DetectionRule)).scalars().all()
    by_code: dict[str, DetectionRule] = {row.rule_code: row for row in existing_rows}

    created_any = False
    for rule_def in BUILTIN_RULES:
        if rule_def.rule_code not in by_code:
            row = DetectionRule(
                rule_code=rule_def.rule_code,
                name=rule_def.name,
                category=rule_def.category,
                description=rule_def.description,
                pattern_or_logic=rule_def.pattern_or_logic,
                default_severity=rule_def.default_severity,
                explanation_template=rule_def.explanation_template,
                is_contextual=rule_def.is_contextual,
                is_active=True,
            )
            db.add(row)
            by_code[rule_def.rule_code] = row
            created_any = True

    if created_any:
        db.flush()

    return by_code


def _build_alert(
    analysis: Analysis,
    entry: LogEntry,
    rule_def: RuleDefinition,
    rule_row: DetectionRule | None,
    explanation: str,
) -> Alert:
    """Construct a persisted Alert model tied to an analysis and log entry."""
    return Alert(
        user_id=analysis.user_id,
        analysis_id=analysis.id,
        log_entry_id=entry.id,
        rule_id=rule_row.id if rule_row else None,
        rule_code=rule_def.rule_code,
        title=rule_def.name,
        category=rule_def.category,
        severity=rule_def.default_severity,
        confidence=rule_def.confidence,
        status="open",
        source_ip=entry.source_ip,
        matched_line=entry.raw_line,
        line_number=entry.line_number,
        explanation=explanation,
    )


def _normalize_ts(ts: datetime | None) -> datetime | None:
    """Ensure datetimes are timezone-aware UTC for safe window comparisons."""
    if ts is None:
        return None
    if ts.tzinfo is None:
        return ts.replace(tzinfo=timezone.utc)
    return ts.astimezone(timezone.utc)


def _evaluate_contextual_failures(
    analysis: Analysis,
    failed_entries_by_ip: dict[str, list[LogEntry]],
    rule_rows: dict[str, DetectionRule],
) -> list[Alert]:
    """Evaluate repeated-failure and brute-force thresholds per source IP."""
    settings = get_settings()
    window_seconds = settings.failure_window_seconds
    repeated_threshold = settings.repeated_failure_threshold
    brute_force_threshold = settings.brute_force_threshold

    alerts: list[Alert] = []
    repeated_def = RULES_BY_CODE["RULE-REPEATED-FAILURES"]
    brute_def = RULES_BY_CODE["RULE-BRUTE-FORCE"]

    for source_ip, ip_entries in failed_entries_by_ip.items():
        if len(ip_entries) < repeated_threshold:
            continue

        # Sort chronologically when timestamps exist; otherwise preserve line order
        ordered = sorted(
            ip_entries,
            key=lambda e: (
                _normalize_ts(e.parsed_timestamp) or datetime.min.replace(tzinfo=timezone.utc),
                e.line_number,
            ),
        )

        # Find the peak sliding window of failed attempts for this IP
        best_window: list[LogEntry] = []
        if all(e.parsed_timestamp is not None for e in ordered):
            left = 0
            for right, right_entry in enumerate(ordered):
                right_ts = _normalize_ts(right_entry.parsed_timestamp)
                assert right_ts is not None
                while left <= right:
                    left_ts = _normalize_ts(ordered[left].parsed_timestamp)
                    assert left_ts is not None
                    if (right_ts - left_ts).total_seconds() > window_seconds:
                        left += 1
                    else:
                        break
                window_slice = ordered[left : right + 1]
                if len(window_slice) >= len(best_window):
                    best_window = window_slice
        else:
            best_window = ordered

        peak_count = len(best_window)
        if peak_count < repeated_threshold:
            continue

        anchor_entry = best_window[-1]
        usernames = sorted({e.username for e in best_window if e.username})
        users_display = ", ".join(usernames) if usernames else "unspecified"

        if peak_count >= brute_force_threshold:
            explanation = brute_def.explanation_template.format(
                ip=source_ip,
                count=peak_count,
                window=window_seconds,
                threshold=brute_force_threshold,
                users=users_display,
            )
            alerts.append(
                _build_alert(
                    analysis=analysis,
                    entry=anchor_entry,
                    rule_def=brute_def,
                    rule_row=rule_rows.get(brute_def.rule_code),
                    explanation=explanation,
                )
            )
        else:
            explanation = repeated_def.explanation_template.format(
                ip=source_ip,
                count=peak_count,
                window=window_seconds,
                threshold=repeated_threshold,
            )
            alerts.append(
                _build_alert(
                    analysis=analysis,
                    entry=anchor_entry,
                    rule_def=repeated_def,
                    rule_row=rule_rows.get(repeated_def.rule_code),
                    explanation=explanation,
                )
            )

    return alerts


def run_detection_on_entries(
    db: Session,
    analysis: Analysis,
    entries: list[LogEntry],
) -> list[Alert]:
    """Execute single-line and contextual rules against parsed log entries."""
    rule_rows = seed_detection_rules(db)
    alerts: list[Alert] = []
    failed_entries_by_ip: dict[str, list[LogEntry]] = defaultdict(list)

    malformed_ip_def = RULES_BY_CODE["RULE-MALFORMED-IP"]

    for entry in entries:
        decoded_line = unquote(entry.raw_line)
        # 1. Single-line regex rules (check both raw and URL-decoded form)
        for rule_def in SINGLE_LINE_REGEX_RULES:
            if rule_def.compiled_regex and (
                rule_def.compiled_regex.search(entry.raw_line)
                or rule_def.compiled_regex.search(decoded_line)
            ):
                alerts.append(
                    _build_alert(
                        analysis=analysis,
                        entry=entry,
                        rule_def=rule_def,
                        rule_row=rule_rows.get(rule_def.rule_code),
                        explanation=rule_def.explanation_template,
                    )
                )
                if rule_def.rule_code == "RULE-FAILED-LOGIN" and entry.source_ip:
                    failed_entries_by_ip[entry.source_ip].append(entry)

        # 2. Strict IP validation check for malformed IP tokens
        _, malformed_ips = extract_ips_from_line(entry.raw_line)
        if malformed_ips:
            explanation = malformed_ip_def.explanation_template.format(
                bad_ips=", ".join(malformed_ips)
            )
            alerts.append(
                _build_alert(
                    analysis=analysis,
                    entry=entry,
                    rule_def=malformed_ip_def,
                    rule_row=rule_rows.get(malformed_ip_def.rule_code),
                    explanation=explanation,
                )
            )

    # 3. Contextual repeated-failure & brute-force thresholds
    alerts.extend(_evaluate_contextual_failures(analysis, failed_entries_by_ip, rule_rows))

    for alert in alerts:
        db.add(alert)
    db.flush()
    return alerts
