"""Azure OpenAI provider — chat completions with JSON output."""
from __future__ import annotations

from dataclasses import replace
import json
import logging
from pydantic import ValidationError

from app.ai.prompts import (
    CAREER_VAULT_GENERATE_RESUME_SYSTEM_PROMPT,
    CAREER_VAULT_METRIC_PROMPT,
    CAREER_VAULT_POLISH_SYSTEM_PROMPT,
    CAREER_VAULT_UPGRADE_SYSTEM_PROMPT,
    COVER_LETTER_SYSTEM_PROMPT,
    EDITOR_SYSTEM_PROMPT,
    INLINE_BULLET_REWRITE_SYSTEM_PROMPT,
    INLINE_SKILLS_ORGANIZE_SYSTEM_PROMPT,
    INLINE_SUMMARY_DRAFT_SYSTEM_PROMPT,
    OUTREACH_KIT_SYSTEM_PROMPT,
    REVIEW_SYSTEM_PROMPT,
    SUGGESTION_EVALUATION_SYSTEM_PROMPT,
    SOURCE_EXTRACTION_SYSTEM_PROMPT,
    SYSTEM_PROMPT,
    TRIM_LONG_BULLETS_SYSTEM_PROMPT,
    build_career_vault_generate_resume_user_prompt,
    build_career_vault_polish_user_prompt,
    build_career_vault_upgrade_user_prompt,
    build_cover_letter_user_prompt,
    build_editor_user_prompt,
    build_inline_bullet_rewrite_user_prompt,
    build_inline_skills_organize_user_prompt,
    build_inline_summary_draft_user_prompt,
    build_outreach_kit_user_prompt,
    build_review_user_prompt,
    build_suggestion_evaluation_user_prompt,
    build_source_extraction_user_prompt,
    build_trim_long_bullets_user_prompt,
    build_user_prompt,
    build_vault_metric_enrich_user_prompt,
)
from app.ai.provider import (
    AnalysisInput,
    LLMProvider,
    ProviderContentFilterError,
    ProviderRateLimitError,
)
from app.config import settings
from app.schemas.resume import ExtractedStructuredResume, PrivateResumeExtraction
from app.services.resume_extraction import prepare_extracted_resume_payload

logger = logging.getLogger("resumeiq.azure-openai")


def _validation_issue_summary(error: ValidationError) -> list[str]:
    issues = []
    for item in error.errors(include_url=False, include_context=False, include_input=False)[:12]:
        location = ".".join(str(part) for part in item["loc"]) or "root"
        issues.append(f"{location}:{item['type']}")
    return issues or ["root:validation_error"]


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

    async def review_resume(self, data: AnalysisInput) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": REVIEW_SYSTEM_PROMPT},
            {"role": "user", "content": build_review_user_prompt(data)},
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
        return json.loads(content)

    async def generate_cover_letter(self, data: AnalysisInput, *, tone: str, length: str) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": COVER_LETTER_SYSTEM_PROMPT},
            {"role": "user", "content": build_cover_letter_user_prompt(data, tone=tone, length=length)},
        ]
        params: dict = {
            "model": self._deployment,
            "messages": messages,
            "response_format": {"type": "json_object"},
            "temperature": 0.3,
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
        return json.loads(content)

    async def generate_outreach_kit(self, data: AnalysisInput, *, recipient_role: str = "recruiter") -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": OUTREACH_KIT_SYSTEM_PROMPT},
            {"role": "user", "content": build_outreach_kit_user_prompt(data, recipient_role=recipient_role)},
        ]
        params: dict = {
            "model": self._deployment,
            "messages": messages,
            "response_format": {"type": "json_object"},
            "temperature": 0.3,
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
        return json.loads(content)

    async def upgrade_resume_with_vault(
        self,
        *,
        resume_data: dict,
        vault_text: str,
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": CAREER_VAULT_UPGRADE_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": build_career_vault_upgrade_user_prompt(
                    resume_data=resume_data,
                    vault_text=vault_text,
                    target_role=target_role,
                    jd_text=jd_text,
                ),
            },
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
        return json.loads(content)

    async def polish_career_vault(
        self,
        *,
        vault_text: str,
    ) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": CAREER_VAULT_POLISH_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": build_career_vault_polish_user_prompt(vault_text),
            },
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
        return json.loads(content)

    async def generate_resume_from_vault(
        self,
        *,
        vault_text: str,
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": CAREER_VAULT_GENERATE_RESUME_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": build_career_vault_generate_resume_user_prompt(
                    vault_text=vault_text,
                    target_role=target_role,
                    jd_text=jd_text,
                ),
            },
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
        return json.loads(content)

    async def rewrite_bullet_inline(
        self,
        *,
        bullet_text: str,
        action: str,
        section: str = "experience",
        entry_title: str | None = None,
        entry_subtitle: str | None = None,
        vault_text: str = "",
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": INLINE_BULLET_REWRITE_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": build_inline_bullet_rewrite_user_prompt(
                    bullet_text=bullet_text,
                    action=action,
                    section=section,
                    entry_title=entry_title,
                    entry_subtitle=entry_subtitle,
                    vault_text=vault_text,
                    target_role=target_role,
                    jd_text=jd_text,
                ),
            },
        ]
        params: dict = {
            "model": self._deployment,
            "messages": messages,
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
            "max_completion_tokens": min(settings.azure_openai_max_output_tokens, 1400),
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
        return json.loads(content)

    async def draft_summary_inline(
        self,
        *,
        resume_data: dict,
        vault_text: str = "",
        target_role: str | None = None,
        jd_text: str | None = None,
        tone: str = "concise",
    ) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": INLINE_SUMMARY_DRAFT_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": build_inline_summary_draft_user_prompt(
                    resume_data=resume_data,
                    vault_text=vault_text,
                    target_role=target_role,
                    jd_text=jd_text,
                    tone=tone,
                ),
            },
        ]
        params: dict = {
            "model": self._deployment,
            "messages": messages,
            "response_format": {"type": "json_object"},
            "temperature": 0.25,
            "max_completion_tokens": min(settings.azure_openai_max_output_tokens, 1200),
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
        return json.loads(content)

    async def trim_long_bullets(
        self,
        *,
        bullets: list[dict],
        vault_text: str = "",
    ) -> dict:
        from openai import BadRequestError, RateLimitError

        if not bullets:
            return {"proposals": []}

        messages = [
            {"role": "system", "content": TRIM_LONG_BULLETS_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": build_trim_long_bullets_user_prompt(
                    bullets=bullets,
                    vault_text=vault_text,
                ),
            },
        ]
        params: dict = {
            "model": self._deployment,
            "messages": messages,
            "response_format": {"type": "json_object"},
            "temperature": 0.15,
            "max_completion_tokens": min(settings.azure_openai_max_output_tokens, 2200),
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
        return json.loads(content)

    async def suggest_skills_inline(
        self,
        *,
        resume_data: dict,
        vault_text: str = "",
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": INLINE_SKILLS_ORGANIZE_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": build_inline_skills_organize_user_prompt(
                    resume_data=resume_data,
                    vault_text=vault_text,
                    target_role=target_role,
                    jd_text=jd_text,
                ),
            },
        ]
        params: dict = {
            "model": self._deployment,
            "messages": messages,
            "response_format": {"type": "json_object"},
            "temperature": 0.15,
            "max_completion_tokens": min(settings.azure_openai_max_output_tokens, 1600),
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
        return json.loads(content)

    async def enrich_vault_metric_bullet(
        self,
        *,
        original_bullet: str,
        answers: list[dict[str, str]],
        section_title: str | None = None,
    ) -> dict:
        from openai import BadRequestError, RateLimitError

        messages = [
            {"role": "system", "content": CAREER_VAULT_METRIC_PROMPT},
            {
                "role": "user",
                "content": build_vault_metric_enrich_user_prompt(
                    original_bullet=original_bullet,
                    answers=answers,
                    section_title=section_title,
                ),
            },
        ]
        params: dict = {
            "model": self._deployment,
            "messages": messages,
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
            "max_completion_tokens": min(settings.azure_openai_max_output_tokens, 600),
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
        return json.loads(content)

    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        """Run the bounded second-pass evaluator with structured JSON only.

        The caller validates IDs and schema again before using any score, so a
        malformed model response degrades the report to ``unverified``.
        """
        if not suggestions:
            return {"evaluations": []}
        params: dict = {
            "model": self._deployment,
            "messages": [
                {"role": "system", "content": SUGGESTION_EVALUATION_SYSTEM_PROMPT},
                {"role": "user", "content": build_suggestion_evaluation_user_prompt(data, suggestions)},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0,
            # Evaluation is concise and intentionally cheaper than generation.
            "max_completion_tokens": min(settings.azure_openai_max_output_tokens, 4000),
        }
        response = await self._create(params)
        content = response.choices[0].message.content or "{}"
        return json.loads(content)

    async def analyze(self, data: AnalysisInput) -> dict:
        from openai import BadRequestError, RateLimitError

        public_data = replace(data, include_resume_editor=False)
        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": build_user_prompt(public_data)},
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

        if data.include_resume_editor:
            editor_params: dict = {
                "model": self._deployment,
                "messages": [
                    {"role": "system", "content": EDITOR_SYSTEM_PROMPT},
                    {"role": "user", "content": build_editor_user_prompt(data)},
                ],
                "response_format": {"type": "json_object"},
                "temperature": 0.1,
                "max_completion_tokens": settings.azure_openai_max_output_tokens,
            }
            failure: Exception | None = None
            for _ in range(2):
                try:
                    editor_response = await self._create(editor_params)
                    editor_content = editor_response.choices[0].message.content or "{}"
                    editor_result = json.loads(editor_content)
                    if "resume_editor" in editor_result and "resume" not in editor_result:
                        editor_result = editor_result["resume_editor"]
                    validated = PrivateResumeExtraction.model_validate(editor_result)
                    result["resume_editor"] = validated.model_dump(mode="json")
                    failure = None
                    break
                except (ValidationError, json.JSONDecodeError, TypeError, KeyError, IndexError) as exc:
                    failure = exc
                    continue
                except (BadRequestError, RateLimitError) as exc:
                    failure = exc
                    break
            if failure is not None:
                # The public readiness report remains useful. Private extraction
                # failure degrades to source re-upload and never logs resume data.
                logger.warning("Private resume provider call failed category=%s", type(failure).__name__)
        return result

    async def extract_resume_source(self, data: AnalysisInput) -> dict | None:
        """Transcribe only source sections; proposals and JD scoring are out of scope."""
        from openai import BadRequestError, RateLimitError

        base_messages = [
            {"role": "system", "content": SOURCE_EXTRACTION_SYSTEM_PROMPT},
            {"role": "user", "content": build_source_extraction_user_prompt(data)},
        ]
        base_params: dict = {
            "model": self._deployment,
            "response_format": {"type": "json_object"},
            "temperature": 0.1,
            "max_completion_tokens": settings.azure_openai_max_output_tokens,
        }
        failure: Exception | None = None
        repair_message: str | None = None
        for attempt in range(2):
            try:
                messages = [*base_messages]
                if repair_message:
                    messages.append({"role": "user", "content": repair_message})
                response = await self._create({**base_params, "messages": messages})
                content = response.choices[0].message.content or "{}"
                raw = json.loads(content)
                if "resume" in raw and "contact" not in raw:
                    raw = raw["resume"]
                prepared = prepare_extracted_resume_payload(
                    raw,
                    candidate_name=data.candidate_name,
                )
                validated = ExtractedStructuredResume.model_validate(prepared)
                return validated.model_dump(mode="json")
            except ValidationError as exc:
                issues = _validation_issue_summary(exc)
                logger.warning(
                    "Private source validation failed attempt=%s issues=%s",
                    attempt + 1,
                    issues,
                )
                failure = exc
                repair_message = (
                    "Your previous response did not match the required schema at these fields: "
                    + ", ".join(issues)
                    + ". Regenerate the JSON from the original source. Use null for absent optional "
                    "values, [] for absent lists, unique section_order values, and HTTP(S) links only."
                )
                continue
            except (json.JSONDecodeError, TypeError, KeyError, IndexError) as exc:
                failure = exc
                repair_message = (
                    "Your previous response was not valid JSON in the required schema. Regenerate "
                    "one JSON object from the original source with no markdown or commentary."
                )
                continue
            except (BadRequestError, RateLimitError) as exc:
                failure = exc
                break
        if failure is not None:
            logger.warning("Private source provider call failed category=%s", type(failure).__name__)
        return None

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
