"""Test that a rate-limited AI provider gracefully falls back to the heuristic analyzer."""
import asyncio

from app.ai.provider import AnalysisInput, LLMProvider, ProviderRateLimitError
from app.services import analysis_service


class _RateLimitedProvider(LLMProvider):
    name = "azure_openai"

    async def analyze(self, data: AnalysisInput) -> dict:
        raise ProviderRateLimitError("rate limited")


def test_rate_limit_falls_back_to_heuristic(monkeypatch):
    monkeypatch.setattr(analysis_service, "get_provider", lambda: _RateLimitedProvider())

    result, provider = asyncio.run(
        analysis_service.run_analysis(
            resume_text="Python, Azure, Docker, C#, REST APIs. 5 years of experience building services.",
            jd_text="Hiring for Azure, Kubernetes, CI/CD, C#, microservices, distributed systems.",
            company="Microsoft",
            role="SDE II",
        )
    )

    assert "fallback" in provider
    assert 0 <= result.overall_match <= 100
    assert "built-in analyzer" in result.summary
