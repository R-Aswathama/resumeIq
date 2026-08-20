"""Tests for the sliding-window rate limiter."""
from starlette.requests import Request

from app.services.ratelimit import SlidingWindowRateLimiter, _client_key


def _request(headers: dict[str, str], client_host: str | None = "10.0.0.5") -> Request:
    scope = {
        "type": "http",
        "headers": [(key.lower().encode(), value.encode()) for key, value in headers.items()],
        "client": (client_host, 12345) if client_host else None,
    }
    return Request(scope)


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


def test_client_key_falls_back_to_direct_peer_without_forwarded_header():
    assert _client_key(_request({})) == "10.0.0.5"


def test_client_key_trusts_only_the_last_forwarded_hop():
    # The first hop is whatever the caller claims and is trivially spoofable; only the
    # last hop, appended by our own reverse proxy, reflects the real peer.
    spoofed = _request({"x-forwarded-for": "1.2.3.4, 203.0.113.9"})
    assert _client_key(spoofed) == "203.0.113.9"


def test_client_key_rejects_spoofed_first_hop_for_rate_limiting():
    limiter = SlidingWindowRateLimiter(max_requests=1, window_seconds=60)
    real_client = "203.0.113.9"
    first_call = _request({"x-forwarded-for": f"1.1.1.1, {real_client}"})
    second_call = _request({"x-forwarded-for": f"2.2.2.2, {real_client}"})

    assert limiter.check(_client_key(first_call))[0] is True
    # A different spoofed first hop must not let the same real caller bypass the limit.
    assert limiter.check(_client_key(second_call))[0] is False
