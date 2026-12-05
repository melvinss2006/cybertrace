"""CyberTrace detection rule definitions (single-line regex & contextual rules)."""

import re
from dataclasses import dataclass
from typing import Optional, Pattern


@dataclass(frozen=True)
class RuleDefinition:
    """Declarative specification of a CyberTrace detection rule."""

    rule_code: str
    name: str
    category: str
    description: str
    pattern_or_logic: str
    default_severity: str
    confidence: str
    explanation_template: str
    is_contextual: bool = False
    compiled_regex: Optional[Pattern[str]] = None


FAILED_LOGIN_REGEX = re.compile(
    r"(?:\bfailed\s+login\b|\blogin\s+failed\b|\bauthentication\s+failure\b"
    r"|\binvalid\s+password\b|\bfailed\s+password\b|\binvalid\s+credentials\b)",
    re.IGNORECASE,
)

SQL_INJECTION_REGEX = re.compile(
    r"(?:'\s*(?:or|and)\s+[\w\d'\"]+(?:\s*=\s*[\w\d'\"]+)?)"
    r"|(?:\bunion(?:\s|\+)+select\b)"
    r"|(?:\bor(?:\s|\+)+1\s*=\s*1(?:\s*--|;|#|$|\s))"
    r"|(?:;\s*(?:drop|delete|insert|update|alter)\s+table\b)"
    r"|(?:\b(?:sleep\(|benchmark\(|waitfor\s+delay|xp_cmdshell)\b)",
    re.IGNORECASE,
)

SUSPICIOUS_URL_REGEX = re.compile(
    r"(?:\.\./|\.\.\\|%2e%2e%2f|%2e%2e/|/etc/passwd|/etc/shadow"
    r"|/\.env\b|/\.git/|/wp-login\.php|/phpmyadmin|/cgi-bin/|cmd\.exe"
    r"|<script\b|%3cscript)",
    re.IGNORECASE,
)


BUILTIN_RULES: tuple[RuleDefinition, ...] = (
    RuleDefinition(
        rule_code="RULE-FAILED-LOGIN",
        name="Failed Login Attempt",
        category="authentication",
        description="Detects single-line authentication failure patterns in logs.",
        pattern_or_logic=FAILED_LOGIN_REGEX.pattern,
        default_severity="low",
        confidence="suspicious",
        explanation_template=(
            "Detected a failed authentication log pattern. Isolated failures may be "
            "benign user typos and are not confirmed attacks on their own."
        ),
        is_contextual=False,
        compiled_regex=FAILED_LOGIN_REGEX,
    ),
    RuleDefinition(
        rule_code="RULE-SQL-INJECTION",
        name="Possible SQL Injection Pattern",
        category="injection",
        description="Detects common SQL injection probe payloads in requests or logs.",
        pattern_or_logic=SQL_INJECTION_REGEX.pattern,
        default_severity="high",
        confidence="suspicious",
        explanation_template=(
            "Observed a pattern resembling a SQL injection probe (e.g., boolean "
            "tautology or UNION SELECT syntax). Inspect server handling before "
            "treating this as a confirmed exploit."
        ),
        is_contextual=False,
        compiled_regex=SQL_INJECTION_REGEX,
    ),
    RuleDefinition(
        rule_code="RULE-SUSPICIOUS-URL",
        name="Suspicious URL or Path Traversal Probe",
        category="web_probe",
        description="Detects directory traversal, sensitive file probes, and XSS markers.",
        pattern_or_logic=SUSPICIOUS_URL_REGEX.pattern,
        default_severity="medium",
        confidence="suspicious",
        explanation_template=(
            "Observed a suspicious URL or path-traversal pattern targeting sensitive "
            "endpoints or files. Check HTTP response status and application logs."
        ),
        is_contextual=False,
        compiled_regex=SUSPICIOUS_URL_REGEX,
    ),
    RuleDefinition(
        rule_code="RULE-MALFORMED-IP",
        name="Malformed or Invalid Source IP",
        category="network",
        description="Flags dotted-quad IP tokens that fail strict ipaddress validation.",
        pattern_or_logic="ipaddress.ip_address(candidate) validation failure",
        default_severity="low",
        confidence="informational",
        explanation_template=(
            "Found an IP-like token ({bad_ips}) that failed strict IPv4/IPv6 "
            "validation. This may reflect log corruption or header spoofing."
        ),
        is_contextual=False,
        compiled_regex=None,
    ),
    RuleDefinition(
        rule_code="RULE-REPEATED-FAILURES",
        name="Repeated Failed Logins from Single IP",
        category="authentication",
        description=(
            "Contextual rule: flags a source IP meeting the repeated-failure "
            "threshold within a configured time window."
        ),
        pattern_or_logic="count(failed_login by source_ip within window) >= repeated_failure_threshold",
        default_severity="medium",
        confidence="suspicious",
        explanation_template=(
            "Source IP {ip} generated {count} failed login events within {window}s "
            "(threshold: {threshold}). This suspicious cluster warrants review, "
            "though it is not a confirmed breach."
        ),
        is_contextual=True,
        compiled_regex=None,
    ),
    RuleDefinition(
        rule_code="RULE-BRUTE-FORCE",
        name="Possible Brute-Force Pattern",
        category="brute_force",
        description=(
            "Contextual rule: flags high-volume failed logins from one source IP "
            "within the configured time window."
        ),
        pattern_or_logic="count(failed_login by source_ip within window) >= brute_force_threshold",
        default_severity="high",
        confidence="high_confidence",
        explanation_template=(
            "Possible brute-force pattern: source IP {ip} recorded {count} failed "
            "login attempts within {window}s (threshold: {threshold}; targeted "
            "accounts: {users}). Verify controls and check for subsequent successes."
        ),
        is_contextual=True,
        compiled_regex=None,
    ),
)

SINGLE_LINE_REGEX_RULES: tuple[RuleDefinition, ...] = tuple(
    rule for rule in BUILTIN_RULES if not rule.is_contextual and rule.compiled_regex is not None
)
RULES_BY_CODE: dict[str, RuleDefinition] = {rule.rule_code: rule for rule in BUILTIN_RULES}
