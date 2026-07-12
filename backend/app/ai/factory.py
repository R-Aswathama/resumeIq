"""Selects the active LLM provider based on configuration."""
from __future__ import annotations

import logging

from app.ai.mock import MockProvider
from app.ai.provider import LLMProvider
from app.config import settings

logger = logging.getLogger("resumeiq.ai")


def get_provider() -> LLMProvider:
    choice = (settings.llm_provider or "auto").lower()

    if choice == "auto":
        choice = "azure_openai" if settings.azure_openai_configured else "mock"

    if choice == "azure_openai":
        try:
            from app.ai.azure_openai import AzureOpenAIProvider

            return AzureOpenAIProvider()
        except Exception as exc:  # pragma: no cover - defensive fallback
            logger.warning("Azure OpenAI unavailable (%s); falling back to heuristic analyzer.", exc)
            return MockProvider()

    return MockProvider()
