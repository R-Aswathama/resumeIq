"""Azure OpenAI provider — chat completions with JSON output."""
from __future__ import annotations

import json

from app.ai.prompts import build_system_prompt, build_user_prompt
from app.ai.provider import (
    AnalysisInput,
    LLMProvider,
    ProviderContentFilterError,
    ProviderRateLimitError,
)
from app.config import settings


class AzureOpenAIProvider(LLMProvider):
    name = "azure_openai"

    def __init__(self) -> None:
        # Imported lazily so the package is optional when using the mock provider.
        from openai import AsyncAzureOpenAI

        if not settings.azure_openai_endpoint:
            raise RuntimeError("AZURE_OPENAI_ENDPOINT is not set.")

        common = {
            "azure_endpoint": settings.azure_openai_endpoint,
            "api_version": settings.azure_openai_api_version,
            "max_retries": 2,
        }

        if settings.azure_openai_api_key:
            # API-key auth (simplest for local experiments).
            self._client = AsyncAzureOpenAI(api_key=settings.azure_openai_api_key, **common)
            self.auth_mode = "api_key"
        else:
            # Keyless auth via Microsoft Entra ID (recommended — no secret to store).
            # Locally this uses your `az login`; in Azure it uses the managed identity.
            from azure.identity import DefaultAzureCredential, get_bearer_token_provider

            token_provider = get_bearer_token_provider(
                DefaultAzureCredential(), settings.azure_openai_scope
            )
            self._client = AsyncAzureOpenAI(azure_ad_token_provider=token_provider, **common)
            self.auth_mode = "entra_id"

        self._deployment = settings.azure_openai_deployment

    async def analyze(self, data: AnalysisInput) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": build_system_prompt(data)},
            {"role": "user", "content": build_user_prompt(data)},
        ]
        params: dict = {
            "model": self._deployment,
            "messages": messages,
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
            "max_completion_tokens": settings.azure_openai_max_output_tokens,
        }
        try:
            response = await self._create(params)
        except RateLimitError as exc:
            retry_after = None
            resp = getattr(exc, "response", None)
            if resp is not None:
                retry_after = resp.headers.get("retry-after")
            raise ProviderRateLimitError(
                "The AI model is rate-limited right now. Please retry in a few seconds.",
                retry_after=retry_after,
            ) from exc
        except BadRequestError as exc:
            msg = str(exc).lower()
            if any(s in msg for s in ("content_filter", "content management policy", "responsibleaipolicyviolation", "jailbreak")):
                raise ProviderContentFilterError(
                    "The submitted content was blocked by the AI safety filter."
                ) from exc
            raise

        content = response.choices[0].message.content or "{}"
        result = json.loads(content)

        # Ensure echoed context fields are present even if the model omits them.
        result.setdefault("candidate_name", data.candidate_name)
        result.setdefault("target_company", data.company)
        result.setdefault("target_role", data.role)
        return result

    async def _create(self, params: dict):
        """Call the model, adapting away parameters a given model doesn't support.

        Reasoning models (gpt-5 / o-series) reject a custom ``temperature`` and use
        ``max_completion_tokens``; older chat models use ``max_tokens``. We adjust and
        retry on those specific 400s so the provider works across model families.
        """
        from openai import BadRequestError

        params = dict(params)
        for _ in range(4):
            try:
                return await self._client.chat.completions.create(**params)
            except BadRequestError as exc:
                msg = str(exc).lower()
                if "temperature" in msg and "temperature" in params:
                    params.pop("temperature", None)
                elif "max_completion_tokens" in msg and "max_completion_tokens" in params:
                    params["max_tokens"] = params.pop("max_completion_tokens")
                elif "max_tokens" in msg and "max_tokens" in params:
                    params.pop("max_tokens", None)
                else:
                    raise
        return await self._client.chat.completions.create(**params)
