"""Strict IPv4/IPv6 validation and classification helpers."""

import ipaddress
import re
from dataclasses import dataclass
from typing import Optional

# Matches dotted-quad candidates (including invalid octets like 999.999.1.1)
_DOTTED_QUAD_RE = re.compile(r"(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3})(?![\d.])")
# Matches common IPv6-like tokens in logs (e.g. ::1, 2001:db8::1, fe80::1)
_IPV6_CANDIDATE_RE = re.compile(r"(?<![\w:])([0-9a-fA-F:]{2,39}:[0-9a-fA-F:]{1,39})(?![\w:])")


@dataclass(frozen=True)
class IPValidationResult:
    """Result of validating and classifying an IP string."""

    raw_value: str
    is_valid: bool
    normalized: Optional[str]
    version: Optional[int]
    classification: str


def validate_ip(value: str) -> IPValidationResult:
    """Validate an IPv4 or IPv6 address and classify its network scope."""
    candidate = value.strip()
    try:
        ip_obj = ipaddress.ip_address(candidate)
    except ValueError:
        return IPValidationResult(
            raw_value=value,
            is_valid=False,
            normalized=None,
            version=None,
            classification="invalid",
        )

    if ip_obj.is_loopback:
        classification = "loopback"
    elif ip_obj.is_private:
        classification = "private"
    elif ip_obj.is_multicast:
        classification = "multicast"
    elif ip_obj.is_reserved:
        classification = "reserved"
    elif ip_obj.is_global:
        classification = "public"
    else:
        classification = "special"

    return IPValidationResult(
        raw_value=value,
        is_valid=True,
        normalized=str(ip_obj),
        version=ip_obj.version,
        classification=classification,
    )


def extract_ips_from_line(line: str) -> tuple[Optional[str], list[str]]:
    """Extract the first valid IP (IPv4 or IPv6) and any malformed dotted-quads."""
    valid_ip: Optional[str] = None
    malformed_ips: list[str] = []

    for match in _DOTTED_QUAD_RE.finditer(line):
        token = match.group(1)
        result = validate_ip(token)
        if result.is_valid:
            if valid_ip is None:
                valid_ip = result.normalized
        else:
            malformed_ips.append(token)

    if valid_ip is None:
        for match in _IPV6_CANDIDATE_RE.finditer(line):
            token = match.group(1)
            # Skip timestamps like 08:11:14 or 12:00:00 (only digits and 2 colons)
            if re.fullmatch(r"\d{2}:\d{2}:\d{2}", token):
                continue
            result = validate_ip(token)
            if result.is_valid:
                valid_ip = result.normalized
                break

    return valid_ip, malformed_ips
