"""Pytest configuration.

Force the deterministic heuristic (mock) provider so tests never call — or require —
a live Azure OpenAI deployment, even when backend/.env points at a real resource.
This keeps the suite hermetic and free to run for anyone who clones the repo.
"""
import os

os.environ["LLM_PROVIDER"] = "mock"
