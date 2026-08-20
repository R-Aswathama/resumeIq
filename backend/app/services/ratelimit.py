"""Lightweight in-memory per-client rate limiting for expensive endpoints.

A sliding-window counter keyed by client IP. This is process-local — fine for a single
instance / MVP. For multi-instance production, swap the store for Redis.
"""
from __future__ import annotations

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request

from app.config import settings


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> tuple[bool, int]:
        """Record a hit for ``key``. Returns (allowed, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            hits = self._hits[key]
            while hits and hits[0] < cutoff:
                hits.popleft()
            if len(hits) >= self.max_requests:
                retry_after = int(self.window_seconds - (now - hits[0])) + 1
                return False, max(retry_after, 1)
            hits.append(now)
            return True, 0


_analyze_limiter = SlidingWindowRateLimiter(
    settings.rate_limit_max, settings.rate_limit_window_seconds
)
_resume_render_limiter = SlidingWindowRateLimiter(
    settings.resume_render_rate_limit_max,
    settings.resume_render_rate_limit_window_seconds,
)
_feedback_limiter = SlidingWindowRateLimiter(
    settings.feedback_rate_limit_max,
    settings.feedback_rate_limit_window_seconds,
)


def _client_key(request: Request) -> str:
    # The first hop is whatever the client sent and is trivially spoofable; only the
    # last hop is the peer IP our own reverse proxy appended, so trust that one.
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        hops = [hop.strip() for hop in forwarded.split(",") if hop.strip()]
        if hops:
            return hops[-1]
    return request.client.host if request.client else "unknown"


def rate_limit_analyze(request: Request) -> None:
    """FastAPI dependency: throttle the analyze endpoint per client IP."""
    allowed, retry_after = _analyze_limiter.check(_client_key(request))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many analysis requests. Please slow down and try again shortly.",
            headers={"Retry-After": str(retry_after)},
        )


def rate_limit_resume_render(user_id: str) -> None:
    """Throttle exact PDF work per authenticated account."""
    allowed, retry_after = _resume_render_limiter.check(user_id)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many PDF preview requests. Pause briefly before trying again.",
            headers={"Retry-After": str(retry_after)},
        )


def rate_limit_guest_resume_render(request: Request) -> None:
    """Throttle exact PDF work per guest client IP (same budget as authenticated callers)."""
    allowed, retry_after = _resume_render_limiter.check(_client_key(request))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many PDF preview requests. Pause briefly before trying again.",
            headers={"Retry-After": str(retry_after)},
        )


def rate_limit_feedback(request: Request) -> None:
    """Throttle public feedback submissions per client IP."""
    allowed, retry_after = _feedback_limiter.check(_client_key(request))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="You have sent several feedback messages. Please try again later.",
            headers={"Retry-After": str(retry_after)},
        )
