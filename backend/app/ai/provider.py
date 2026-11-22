"""LLM provider abstraction.

A provider takes an :class:`AnalysisInput` and returns a plain ``dict`` that
validates against :class:`app.schemas.AnalysisResult`. This keeps the rest of the
app decoupled from any specific model vendor.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.services.evidence_mapping import EvidenceContext


@dataclass
class AnalysisInput:
    resume_text: str
    jd_text: str
    company: str | None = None
    role: str | None = None
    candidate_name: str | None = None
    company_profile: dict | None = None
    include_resume_editor: bool = False
    evidence_context: EvidenceContext | None = field(default=None, repr=False)
    vault_text: str | None = None


class ProviderRateLimitError(RuntimeError):
    """Raised when the model provider returns a rate-limit response (HTTP 429)."""

    def __init__(self, message: str, retry_after: str | int | None = None) -> None:
        super().__init__(message)
        self.retry_after = retry_after


class ProviderContentFilterError(RuntimeError):
    """Raised when the model's safety/content filter blocks the request (e.g. jailbreak)."""


class ProviderUnavailableError(RuntimeError):
    """Raised when the configured AI provider is unconfigured or fails to initialize (HTTP 503)."""


class LLMProvider(ABC):
    #: short identifier stored alongside each analysis
    name: str = "base"

    @abstractmethod
    async def analyze(self, data: AnalysisInput) -> dict:
        """Produce an analysis dict matching the AnalysisResult schema."""
        raise NotImplementedError

    async def review_resume(self, data: AnalysisInput) -> dict:
        """Produce a job-agnostic resume review dict matching ResumeReview. Optional."""
        raise NotImplementedError

    async def generate_cover_letter(self, data: AnalysisInput, *, tone: str, length: str) -> dict:
        """Produce a cover letter dict matching CoverLetter. Optional."""
        raise NotImplementedError

    async def generate_outreach_kit(self, data: AnalysisInput, *, recipient_role: str = "recruiter") -> dict:
        """Produce an outreach kit dict matching OutreachKit. Optional."""
        raise NotImplementedError

    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        """Score already-generated public suggestions against their source documents.

        ``None`` means that this provider has no secondary evaluator. Callers must
        keep the result visibly unverified rather than treating that as a pass.
        """
        return None

    async def extract_resume_source(self, data: AnalysisInput) -> dict | None:
        """Optionally transcribe only the private structured source resume."""
        return None

    async def upgrade_resume_with_vault(
        self,
        *,
        resume_data: dict,
        vault_text: str,
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        """Mine metrics from career vault and suggest math-enriched bullet upgrades."""
        raise NotImplementedError

    async def polish_career_vault(
        self,
        *,
        vault_text: str,
    ) -> dict:
        """Strip source code, stack traces, and noise; organize vault notes into high-impact Markdown."""
        raise NotImplementedError

    async def generate_resume_from_vault(
        self,
        *,
        vault_text: str,
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        """Synthesize a complete tailored StructuredResume draft from Career Vault notes."""
        raise NotImplementedError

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
        """Rewrite a single resume bullet inline, grounded in optional Career Vault notes and JD."""
        raise NotImplementedError

    async def draft_summary_inline(
        self,
        *,
        resume_data: dict,
        vault_text: str = "",
        target_role: str | None = None,
        jd_text: str | None = None,
        tone: str = "concise",
    ) -> dict:
        """Draft a crisp 2-3 line professional summary from the active resume and Career Vault."""
        raise NotImplementedError

    async def trim_long_bullets(
        self,
        *,
        bullets: list[dict],
        vault_text: str = "",
    ) -> dict:
        """Trim filler words only from long (3+ line) resume bullets while preserving every real metric."""
        raise NotImplementedError

    async def suggest_skills_inline(
        self,
        *,
        resume_data: dict,
        vault_text: str = "",
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        """Organize existing resume skills cleanly and surface verified skills from Career Vault and bullets."""
        raise NotImplementedError

    async def enrich_vault_metric_bullet(
        self,
        *,
        original_bullet: str,
        answers: list[dict[str, str]],
        section_title: str | None = None,
    ) -> dict:
        """Rewrite a weak Career Vault bullet using candidate metric answers into a Google XYZ bullet."""
        raise NotImplementedError




