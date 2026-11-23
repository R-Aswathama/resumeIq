"""Test strict LLM-only mode: real provider errors and missing config propagate cleanly instead of falling back to MockProvider."""
import asyncio

from fastapi.testclient import TestClient
import pytest

from app.ai import factory
from app.ai.mock import MockProvider
from app.ai.provider import (
    AnalysisInput,
    LLMProvider,
    ProviderContentFilterError,
    ProviderRateLimitError,
    ProviderUnavailableError,
)
from app.auth import CurrentAuthContext
from app.config import settings
from app.main import app
from app.models import User
from app.services import analysis_service, vault_service


class _RateLimitedProvider(LLMProvider):
    name = "azure_openai"

    async def analyze(self, data: AnalysisInput) -> dict:
        raise ProviderRateLimitError("The AI model is rate-limited right now.", retry_after="5")

    async def review_resume(self, data: AnalysisInput) -> dict:
        raise ProviderRateLimitError("The AI model is rate-limited right now.", retry_after="5")

    async def polish_career_vault(self, *, vault_text: str) -> dict:
        raise ProviderRateLimitError("The AI model is rate-limited right now.", retry_after="12")


class _FilteredProvider(LLMProvider):
    name = "azure_openai"

    async def analyze(self, data: AnalysisInput) -> dict:
        raise ProviderContentFilterError("The submitted content was blocked by the AI safety filter.")

    async def polish_career_vault(self, *, vault_text: str) -> dict:
        raise ProviderContentFilterError("The submitted content was blocked by the AI safety filter.")


def test_rate_limit_propagates_without_silent_mock_fallback(monkeypatch):
    monkeypatch.setattr(analysis_service, "get_provider", lambda: _RateLimitedProvider())

    with pytest.raises(ProviderRateLimitError, match="rate-limited"):
        asyncio.run(
            analysis_service.run_analysis(
                resume_text="Python, Azure, Docker, C#, REST APIs. 5 years of experience building services.",
                jd_text="Hiring for Azure, Kubernetes, CI/CD, C#, microservices, distributed systems.",
                company="Microsoft",
                role="SDE II",
            )
        )

    with pytest.raises(ProviderRateLimitError, match="rate-limited"):
        asyncio.run(
            analysis_service.run_review(
                resume_text="Python, Azure, Docker, C#, REST APIs.",
            )
        )


def test_content_filter_propagates_without_silent_mock_fallback(monkeypatch):
    monkeypatch.setattr(analysis_service, "get_provider", lambda: _FilteredProvider())

    with pytest.raises(ProviderContentFilterError, match="safety filter"):
        asyncio.run(
            analysis_service.run_analysis(
                resume_text="Python, Azure, Docker.",
                jd_text="Hiring for Azure and Kubernetes.",
            )
        )


def test_get_provider_refuses_silent_mock_fallback_when_unconfigured_or_init_fails(monkeypatch):
    # Explicit mock mode works for tests / offline dev
    monkeypatch.setattr(settings, "llm_provider", "mock")
    assert isinstance(factory.get_provider(), MockProvider)

    # Auto mode without Azure endpoint must fail closed with ProviderUnavailableError (never MockProvider)
    monkeypatch.setattr(settings, "llm_provider", "auto")
    monkeypatch.setattr(settings, "azure_openai_endpoint", None)
    with pytest.raises(ProviderUnavailableError, match="not configured"):
        factory.get_provider()

    # Azure mode whose provider init raises must fail closed (never MockProvider)
    monkeypatch.setattr(settings, "llm_provider", "azure_openai")
    monkeypatch.setattr(settings, "azure_openai_endpoint", "https://example.openai.azure.com")
    from app.ai import azure_openai

    def _boom():
        raise RuntimeError("credential init failed")

    monkeypatch.setattr(azure_openai, "AzureOpenAIProvider", _boom)
    with pytest.raises(ProviderUnavailableError, match="temporarily unavailable"):
        factory.get_provider()


def test_analyze_route_returns_503_when_provider_unavailable(monkeypatch):
    from app.api import routes_analysis
    from app.auth import require_current_auth_context
    from app.models import AuthSession

    monkeypatch.setattr(settings, "llm_provider", "auto")
    monkeypatch.setattr(settings, "azure_openai_endpoint", None)

    fake_user = User(id="analyze-503-user")
    fake_session = AuthSession(id="sess-analyze-503", user_id="analyze-503-user")
    fake_ctx = CurrentAuthContext(user=fake_user, session=fake_session)
    app.dependency_overrides[require_current_auth_context] = lambda: fake_ctx
    monkeypatch.setattr(routes_analysis, "require_csrf", lambda _req, _ctx: None)
    try:
        client = TestClient(app)
        resp = client.post(
            "/api/analyze",
            files={"resume": ("resume.txt", b"Senior Backend Engineer with Python and SQL experience.", "text/plain")},
            data={"jd_text": "Hiring Senior Backend Engineer with Python, SQL, and Docker production experience."},
        )
        assert resp.status_code == 503
        assert "unavailable" in resp.json()["detail"].lower()
    finally:
        app.dependency_overrides.pop(require_current_auth_context, None)


def test_vault_ai_routes_return_clean_429_400_and_503_errors(monkeypatch):
    from app.api import routes_vault
    from app.auth import require_current_auth_context
    from app.models import AuthSession

    fake_user = User(id="vault-err-user")
    fake_session = AuthSession(id="sess-vault-err", user_id="vault-err-user")
    fake_ctx = CurrentAuthContext(user=fake_user, session=fake_session)
    app.dependency_overrides[require_current_auth_context] = lambda: fake_ctx
    monkeypatch.setattr(routes_vault, "require_csrf", lambda _req, _ctx: None)
    try:
        client = TestClient(app)

        # 1. Rate limit -> HTTP 429 with Retry-After
        monkeypatch.setattr(vault_service, "get_provider", lambda: _RateLimitedProvider())
        res_429 = client.post("/api/vault/polish", json={"raw_content": "Built scalable services."})
        assert res_429.status_code == 429
        assert res_429.headers.get("retry-after") == "12"
        assert "rate-limited" in res_429.json()["detail"].lower()

        # 2. Content filter -> HTTP 400
        monkeypatch.setattr(vault_service, "get_provider", lambda: _FilteredProvider())
        res_400 = client.post("/api/vault/polish", json={"raw_content": "Built scalable services."})
        assert res_400.status_code == 400
        assert "safety filter" in res_400.json()["detail"].lower()

        # 3. Unconfigured provider -> HTTP 503
        monkeypatch.setattr(vault_service, "get_provider", factory.get_provider)
        monkeypatch.setattr(settings, "llm_provider", "auto")
        monkeypatch.setattr(settings, "azure_openai_endpoint", None)
        res_503 = client.post("/api/vault/polish", json={"raw_content": "Built scalable services."})
        assert res_503.status_code == 503
        assert "unavailable" in res_503.json()["detail"].lower()
    finally:
        app.dependency_overrides.pop(require_current_auth_context, None)
