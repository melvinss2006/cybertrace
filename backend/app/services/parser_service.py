"""Log parsing and normalization for .txt, .log, and .csv files."""

import csv
import io
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from app.detection_rules.ip_validator import extract_ips_from_line, validate_ip

_ISO_TS_RE = re.compile(
    r"(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)"
)
_CLF_TS_RE = re.compile(r"\[(\d{2}/[A-Za-z]{3}/\d{4}:\d{2}:\d{2}:\d{2}\s+[+-]\d{4})\]")
_SYSLOG_TS_RE = re.compile(r"^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\b")

_USER_PATTERNS = (
    re.compile(r"\buser(?:name)?[=:\s]+([A-Za-z0-9_.-]+)", re.IGNORECASE),
    re.compile(r"\bfor\s+(?:invalid\s+user\s+)?([A-Za-z0-9_.-]+)\s+from\b", re.IGNORECASE),
)

_HTTP_RE = re.compile(
    r"\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+([^\s\"']+)(?:\s+HTTP/\d\.\d\"?)?(?:\s+(\d{3}))?\b"
)
_TRAILING_STATUS_RE = re.compile(r"\s(\d{3})(?:\s|$)")
_LOG_LEVEL_RE = re.compile(r"\b(CRITICAL|ERROR|WARN(?:ING)?|INFO|DEBUG)\b", re.IGNORECASE)

_FAILED_HINT_RE = re.compile(
    r"(?:failed\s+login|login\s+failed|authentication\s+failure|invalid\s+password|failed\s+password)",
    re.IGNORECASE,
)
_SUCCESS_HINT_RE = re.compile(
    r"(?:login\s+succeeded|accepted\s+password|authenticated\s+successfully|session\s+opened)",
    re.IGNORECASE,
)


@dataclass
class ParsedLogLine:
    """Normalized representation of a single log line or CSV record."""

    line_number: int
    raw_line: str
    parsed_timestamp: Optional[datetime]
    source_ip: Optional[str]
    username: Optional[str]
    event_type: Optional[str]
    http_method: Optional[str]
    request_path: Optional[str]
    status_code: Optional[int]
    normalized_data: Dict[str, Any]


def parse_timestamp(text: str) -> Optional[datetime]:
    """Extract and normalize an ISO-8601, CLF, or syslog timestamp to UTC."""
    iso_match = _ISO_TS_RE.search(text)
    if iso_match:
        raw_ts = iso_match.group(1).replace("Z", "+00:00")
        try:
            dt = datetime.fromisoformat(raw_ts)
            return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
        except ValueError:
            pass

    clf_match = _CLF_TS_RE.search(text)
    if clf_match:
        try:
            return datetime.strptime(clf_match.group(1), "%d/%b/%Y:%H:%M:%S %z").astimezone(
                timezone.utc
            )
        except ValueError:
            pass

    syslog_match = _SYSLOG_TS_RE.search(text)
    if syslog_match:
        try:
            current_year = datetime.now(timezone.utc).year
            parsed = datetime.strptime(
                f"{current_year} {syslog_match.group(1)}", "%Y %b %d %H:%M:%S"
            )
            return parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            pass

    return None


def _extract_username(text: str) -> Optional[str]:
    """Extract a username token if present in standard log phrasing."""
    for pattern in _USER_PATTERNS:
        match = pattern.search(text)
        if match:
            candidate = match.group(1)
            if candidate.lower() not in {"from", "failed", "login", "invalid"}:
                return candidate
    return None


def _classify_event_type(line: str, http_method: Optional[str]) -> str:
    """Assign a normalized event_type category to a log line."""
    if _FAILED_HINT_RE.search(line):
        return "login_failure"
    if _SUCCESS_HINT_RE.search(line):
        return "login_success"
    if http_method is not None:
        return "http_request"
    return "log_event"


def _extract_log_level(line: str) -> Optional[str]:
    """Extract normalized log severity level token if present."""
    match = _LOG_LEVEL_RE.search(line)
    if not match:
        return None
    lvl = match.group(1).upper()
    return "WARN" if lvl == "WARNING" else lvl


def parse_text_line(line_number: int, raw_line: str) -> ParsedLogLine:
    """Parse and normalize a plain-text .log or .txt line."""
    parsed_ts = parse_timestamp(raw_line)
    source_ip, _ = extract_ips_from_line(raw_line)
    username = _extract_username(raw_line)

    http_method: Optional[str] = None
    request_path: Optional[str] = None
    status_code: Optional[int] = None

    http_match = _HTTP_RE.search(raw_line)
    if http_match:
        http_method = http_match.group(1).upper()
        request_path = http_match.group(2)
        if http_match.group(3):
            status_code = int(http_match.group(3))
        else:
            after_path = raw_line[http_match.end(2) :]
            trailing = _TRAILING_STATUS_RE.search(after_path)
            if trailing:
                code = int(trailing.group(1))
                if 100 <= code <= 599:
                    status_code = code

    normalized: Dict[str, Any] = {"format": "text"}
    level = _extract_log_level(raw_line)
    if level:
        normalized["level"] = level
    if source_ip:
        ip_info = validate_ip(source_ip)
        normalized["ip_version"] = ip_info.version
        normalized["ip_classification"] = ip_info.classification

    return ParsedLogLine(
        line_number=line_number,
        raw_line=raw_line,
        parsed_timestamp=parsed_ts,
        source_ip=source_ip,
        username=username,
        event_type=_classify_event_type(raw_line, http_method),
        http_method=http_method,
        request_path=request_path,
        status_code=status_code,
        normalized_data=normalized,
    )


def _pick_first(row: Dict[str, str], keys: tuple[str, ...]) -> Optional[str]:
    """Return the first non-empty value matching any normalized column name."""
    lowered = {k.strip().lower(): (v.strip() if v is not None else "") for k, v in row.items() if k}
    for key in keys:
        val = lowered.get(key)
        if val:
            return val
    return None


def parse_log_content(content: str, extension: str) -> tuple[int, list[ParsedLogLine]]:
    """Parse uploaded log content (.txt, .log, .csv) into normalized entries."""
    ext = extension.lower()
    raw_lines = content.splitlines()
    total_lines = len(raw_lines)

    if ext == ".csv":
        entries: list[ParsedLogLine] = []
        reader = csv.DictReader(io.StringIO(content))
        if not reader.fieldnames:
            return total_lines, []

        for idx, row in enumerate(reader, start=2):
            values = [v.strip() for v in row.values() if v is not None and v.strip()]
            if not values:
                continue
            raw_line = raw_lines[idx - 1] if idx - 1 < len(raw_lines) else ",".join(values)
            ts_val = _pick_first(row, ("timestamp", "time", "date", "datetime"))
            ip_val = _pick_first(row, ("source_ip", "src_ip", "ip", "client_ip", "remote_addr"))
            user_val = _pick_first(row, ("username", "user", "account"))
            event_val = _pick_first(row, ("event_type", "event", "action", "message", "msg"))
            method_val = _pick_first(row, ("http_method", "method"))
            path_val = _pick_first(row, ("request_path", "path", "url", "uri"))
            status_val = _pick_first(row, ("status_code", "status", "code"))

            parsed_ts = parse_timestamp(ts_val) if ts_val else parse_timestamp(raw_line)
            valid_ip: Optional[str] = None
            if ip_val:
                ip_res = validate_ip(ip_val)
                if ip_res.is_valid:
                    valid_ip = ip_res.normalized
            if valid_ip is None:
                valid_ip, _ = extract_ips_from_line(raw_line)

            status_int: Optional[int] = None
            if status_val and status_val.isdigit():
                status_int = int(status_val)

            normalized_data: Dict[str, Any] = {
                "format": "csv",
                "fields": {k: v for k, v in row.items() if k},
            }
            level_val = _pick_first(row, ("level", "severity", "log_level")) or _extract_log_level(
                raw_line
            )
            if level_val:
                lvl = level_val.upper()
                normalized_data["level"] = "WARN" if lvl == "WARNING" else lvl
            if valid_ip:
                ip_info = validate_ip(valid_ip)
                normalized_data["ip_version"] = ip_info.version
                normalized_data["ip_classification"] = ip_info.classification

            entries.append(
                ParsedLogLine(
                    line_number=idx,
                    raw_line=raw_line,
                    parsed_timestamp=parsed_ts,
                    source_ip=valid_ip,
                    username=user_val or _extract_username(raw_line),
                    event_type=event_val or _classify_event_type(raw_line, method_val),
                    http_method=method_val.upper() if method_val else None,
                    request_path=path_val,
                    status_code=status_int,
                    normalized_data=normalized_data,
                )
            )
        return total_lines, entries

    # Plain-text .txt or .log
    entries = []
    for line_no, raw_line in enumerate(raw_lines, start=1):
        if not raw_line.strip():
            continue
        entries.append(parse_text_line(line_no, raw_line))
    return total_lines, entries
