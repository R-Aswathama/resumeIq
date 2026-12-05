"""Fields visible to anyone holding an active candidate showcase link."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.analysis import AnalysisResult
from app.schemas.evidence import DocumentSource, RequirementEvidenceReport


class ShowcasePassage(BaseModel):
    source: DocumentSource
    text: str
    locator: str
    passage_id: str
    document_version: str
    start: int
    end: int
    line_start: int
    line_end: int


class ShowcaseRequirement(BaseModel):
    id: str
    topic: str
    importance: Literal["required", "preferred", "unspecified"]
    match_status: Literal["potential_support"]
    requirement: ShowcasePassage
    resume_evidence: list[ShowcasePassage]


class ShowcaseEvidence(BaseModel):
    resume_version: str
    job_description_version: str
    resume_truncated: bool
    job_description_truncated: bool
    requirements_truncated: bool
    method: Literal["lexical_alias_v1"]
    requirements: list[ShowcaseRequirement]

    @classmethod
    def from_mapping(cls, mapping: RequirementEvidenceReport) -> ShowcaseEvidence:
        matches = []
        for item in mapping.requirements:
            if (item.match_status != "potential_support" or item.requirement.source != "job_description"
                    or item.requirement.document_version != mapping.job_description_version):
                continue
            evidence = [p for p in item.resume_evidence if p.source == "resume" and p.document_version == mapping.resume_version]
            if evidence:
                matches.append(item.model_copy(update={"resume_evidence": evidence}))
        return cls.model_validate(mapping.model_copy(update={"requirements": matches}), from_attributes=True)


class ShowcaseResult(BaseModel):
    candidate_name: str | None = None
    target_role: str | None = None
    target_company: str | None = None
    level_fit: str | None = None
    level_fit_note: str | None = None
    overall_match: int
    ats_score: int
    summary: str
    strengths: list[str] = Field(default_factory=list)
    requirement_evidence: ShowcaseEvidence | None = None

    @classmethod
    def from_analysis(cls, result: AnalysisResult | dict) -> ShowcaseResult:
        data = result.model_dump() if isinstance(result, AnalysisResult) else result
        mapping = data.get("requirement_evidence")
        return cls.model_validate({
            **data,
            "requirement_evidence": ShowcaseEvidence.from_mapping(RequirementEvidenceReport.model_validate(mapping))
            if mapping is not None else None,
        })


class ShowcaseResponse(BaseModel):
    result: ShowcaseResult
    demo: bool
