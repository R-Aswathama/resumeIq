"""Bounded provenance returned only with the report the caller may access."""
from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


DocumentSource = Literal["resume", "job_description"]


class SourceCitation(BaseModel):
    passage_id: str = Field(min_length=1, max_length=96)
    document_version: str = Field(pattern=r"^[a-f0-9]{64}$")
    start: int = Field(ge=0)
    end: int = Field(gt=0)
    line_start: int = Field(ge=1)
    line_end: int = Field(ge=1)

    @model_validator(mode="after")
    def valid_span(self):
        if self.end <= self.start or self.line_end < self.line_start:
            raise ValueError("Invalid source span.")
        return self


class SourcePassage(SourceCitation):
    source: DocumentSource
    locator: str = Field(min_length=1, max_length=160)
    text: str = Field(min_length=1, max_length=500)

    @model_validator(mode="after")
    def exact_text_length(self):
        if self.end - self.start != len(self.text):
            raise ValueError("Source text must match its character span.")
        return self


class RequirementEvidence(BaseModel):
    id: str = Field(min_length=1, max_length=96)
    topic: str = Field(min_length=1, max_length=500)
    importance: Literal["required", "preferred", "unspecified"]
    requirement: SourcePassage
    resume_evidence: list[SourcePassage] = Field(default_factory=list, max_length=2)
    match_status: Literal["potential_support", "needs_clarification", "not_found"]


class RequirementEvidenceReport(BaseModel):
    method: Literal["lexical_alias_v1"] = "lexical_alias_v1"
    resume_version: str = Field(pattern=r"^[a-f0-9]{64}$")
    job_description_version: str = Field(pattern=r"^[a-f0-9]{64}$")
    resume_truncated: bool = False
    job_description_truncated: bool = False
    requirements_truncated: bool = False
    requirements: list[RequirementEvidence] = Field(default_factory=list, max_length=24)


class SuggestedCitation(BaseModel):
    """Model output contains references only; it cannot supply quotes or URLs."""

    model_config = ConfigDict(extra="forbid", strict=True)
    suggestion_id: str = Field(min_length=1, max_length=96)
    source_ids: list[Annotated[str, Field(min_length=1, max_length=96)]] = Field(min_length=1, max_length=5)


class SuggestedCitationBatch(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    citations: list[SuggestedCitation] = Field(max_length=80)
