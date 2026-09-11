"""LLM provider abstraction.

A provider takes an :class:`AnalysisInput` and returns a plain ``dict`` that
validates against :class:`app.schemas.AnalysisResult`. This keeps the rest of the
app decoupled from any specific model vendor.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Literal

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


class ProviderRateLimitError(RuntimeError):
    """Raised when the model provider returns a rate-limit response (HTTP 429)."""

    def __init__(self, message: str, retry_after: str | int | None = None) -> None:
        super().__init__(message)
        self.retry_after = retry_after


class ProviderContentFilterError(RuntimeError):
    """Raised when the model's safety/content filter blocks the request (e.g. jailbreak)."""


@dataclass(frozen=True)
class EmbeddingBatch:
    vectors: list[list[float]] = field(repr=False)
    input_tokens: int | None = None


class EmbeddingProviderError(RuntimeError):
    code: Literal["not_configured", "provider_unavailable", "invalid_response"]

    def __init__(self, code: Literal["not_configured", "provider_unavailable", "invalid_response"]):
        super().__init__(code)
        self.code = code


class LLMProvider(ABC):
    #: short identifier stored alongside each analysis
    name: str = "base"

    async def embed_texts(self, texts: list[str]) -> EmbeddingBatch:
        """Embed a bounded batch using a dedicated deployment; no synthetic fallback."""
        raise EmbeddingProviderError("not_configured")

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

    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        """Score already-generated public suggestions against their source documents.

        ``None`` means that this provider has no secondary evaluator. Callers must
        keep the result visibly unverified rather than treating that as a pass.
        """
        return None

    async def extract_resume_source(self, data: AnalysisInput) -> dict | None:
        """Optionally transcribe only the private structured source resume."""
        return None
