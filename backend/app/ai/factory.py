"""Selects the active LLM provider based on configuration.

Strict LLM-only policy: MockProvider is ONLY returned when LLM_PROVIDER=mock is
explicitly configured (such as automated tests or offline local development).
Production and auto mode never silently fall back to local mock/heuristic output.
"""
from __future__ import annotations

import logging

from app.ai.mock import MockProvider
from app.ai.provider import LLMProvider, ProviderUnavailableError
from app.config import settings

logger = logging.getLogger("resumeiq.ai")


def get_provider() -> LLMProvider:
    choice = (settings.llm_provider or "auto").strip().lower()

    if choice == "mock":
        return MockProvider()

    if choice in {"auto", "azure_openai"}:
        if not settings.azure_openai_configured:
            logger.error("Azure OpenAI is not configured (llm_provider=%s); refusing mock fallback.", choice)
            raise ProviderUnavailableError(
                "AI analysis is currently unavailable because the AI provider is not configured."
            )
        try:
            from app.ai.azure_openai import AzureOpenAIProvider

            return AzureOpenAIProvider()
        except Exception as exc:
            logger.error("Azure OpenAI initialization failed category=%s; refusing mock fallback.", type(exc).__name__)
            raise ProviderUnavailableError(
                "AI analysis is temporarily unavailable. Please try again shortly."
            ) from exc

    logger.error("Unsupported LLM_PROVIDER value configured.")
    raise ProviderUnavailableError("AI analysis is unavailable due to an invalid provider configuration.")
