"""Tests for the sliding-window rate limiter."""
from app.services.ratelimit import SlidingWindowRateLimiter


def test_allows_up_to_max_then_blocks():
    rl = SlidingWindowRateLimiter(max_requests=3, window_seconds=60)
    assert rl.check("client-a")[0] is True
    assert rl.check("client-a")[0] is True
    assert rl.check("client-a")[0] is True

    allowed, retry_after = rl.check("client-a")
    assert allowed is False
    assert retry_after >= 1


def test_limit_is_per_client_key():
    rl = SlidingWindowRateLimiter(max_requests=1, window_seconds=60)
    assert rl.check("client-a")[0] is True
    assert rl.check("client-a")[0] is False
    # A different client is unaffected.
    assert rl.check("client-b")[0] is True
