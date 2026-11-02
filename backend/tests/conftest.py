"""Pytest configuration.

Force the deterministic heuristic (mock) provider so tests never call — or require —
a live Azure OpenAI deployment, even when backend/.env points at a real resource.
This keeps the suite hermetic and free to run for anyone who clones the repo.
"""
import os

os.environ["LLM_PROVIDER"] = "mock"
os.environ["FLEXIBLE_RESUME_BUILDER_ENABLED"] = "false"
os.environ["COVER_LETTER_ENABLED"] = "false"

from app.migrations import run_migrations

# Some existing modules instantiate TestClient without entering its lifespan.
# Migrate once during collection so their shared local database matches the
# schema that a real FastAPI startup now guarantees.
run_migrations()

import pytest
from app.config import settings
from app.services import ratelimit
from app.services.ratelimit import SlidingWindowRateLimiter


@pytest.fixture(autouse=True)
def reset_rate_limiters(monkeypatch):
    monkeypatch.setattr(
        ratelimit,
        "_analyze_limiter",
        SlidingWindowRateLimiter(settings.rate_limit_max, settings.rate_limit_window_seconds),
    )
    monkeypatch.setattr(
        ratelimit,
        "_resume_render_limiter",
        SlidingWindowRateLimiter(
            settings.resume_render_rate_limit_max,
            settings.resume_render_rate_limit_window_seconds,
        ),
    )
    monkeypatch.setattr(
        ratelimit,
        "_feedback_limiter",
        SlidingWindowRateLimiter(
            settings.feedback_rate_limit_max,
            settings.feedback_rate_limit_window_seconds,
        ),
    )

