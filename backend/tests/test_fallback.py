"""Test strict LLM-only mode: real provider errors propagate cleanly instead of falling back to MockProvider."""
import asyncio

import pytest

from app.ai.provider import AnalysisInput, LLMProvider, ProviderContentFilterError, ProviderRateLimitError
from app.services import analysis_service


class _RateLimitedProvider(LLMProvider):
    name = "azure_openai"

    async def analyze(self, data: AnalysisInput) -> dict:
        raise ProviderRateLimitError("The AI model is rate-limited right now.", retry_after="5")

    async def review_resume(self, data: AnalysisInput) -> dict:
        raise ProviderRateLimitError("The AI model is rate-limited right now.", retry_after="5")


class _FilteredProvider(LLMProvider):
    name = "azure_openai"

    async def analyze(self, data: AnalysisInput) -> dict:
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
