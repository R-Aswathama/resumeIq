"""Pytest configuration.

Force the deterministic heuristic (mock) provider so tests never call — or require —
a live Azure OpenAI deployment, even when backend/.env points at a real resource.
This keeps the suite hermetic and free to run for anyone who clones the repo.
"""
import os

os.environ["LLM_PROVIDER"] = "mock"

from app.migrations import run_migrations

# Some existing modules instantiate TestClient without entering its lifespan.
# Migrate once during collection so their shared local database matches the
# schema that a real FastAPI startup now guarantees.
run_migrations()
