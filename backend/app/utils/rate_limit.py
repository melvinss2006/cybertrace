"""Lightweight in-memory sliding-window rate limiter for sensitive endpoints."""

import time
from collections import defaultdict, deque
from collections.abc import Callable
from threading import Lock

from fastapi import Request, status

from app.config import get_settings
from app.utils.errors import AppError


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by scope + client IP."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        """Record a hit and raise AppError(429) if the window quota is exceeded."""
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                retry_after = max(1, int(bucket[0] + window_seconds - now) + 1)
                raise AppError(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    code="rate_limit_exceeded",
                    message="Too many requests. Please wait before retrying.",
                    headers={"Retry-After": str(retry_after)},
                )
            bucket.append(now)

    def reset(self) -> None:
        """Clear all recorded rate-limit buckets (useful in isolated tests)."""
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def rate_limit_dependency(
    scope: str,
    max_requests: int | None = None,
    window_seconds: int | None = None,
) -> Callable[[Request], None]:
    """Create a FastAPI dependency enforcing per-client-IP rate limits."""

    def _enforce(request: Request) -> None:
        settings = get_settings()
        if not settings.rate_limit_enabled:
            return
        client_host = request.client.host if request.client else "unknown"
        limit = max_requests if max_requests is not None else settings.auth_rate_limit_requests
        window = (
            window_seconds
            if window_seconds is not None
            else settings.auth_rate_limit_window_seconds
        )
        rate_limiter.check(f"{scope}:{client_host}", limit, window)

    return _enforce
