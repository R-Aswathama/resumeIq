"""Pydantic schemas describing the readiness report (API contract + LLM output shape)."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class BulletImprovement(BaseModel):
    original: str
    improved: str
    reason: str | None = None


class ResumeAddition(BaseModel):
    section: str = Field(..., description="Where it goes: Summary | Skills | Experience | Projects | Education")
    add: str = Field(..., description="Concrete thing to add — a bullet, keyword line, metric, or section")
    reason: str = Field(..., description="Why it makes the resume a better fit for THIS job")


class RoadmapItem(BaseModel):
    skill: str
    match_gain: int = Field(..., description="Estimated overall-match percentage points gained")
    resource: str
    resource_url: str | None = None
    hours: float
    provider: str | None = None


class InterviewQuestion(BaseModel):
    question: str
    category: str = Field(..., description="Coding | System Design | Behavioral | Project Deep-Dive")
    based_on: str | None = Field(None, description="Resume/JD element this question probes")
    hint: str | None = None


class CompanyDimension(BaseModel):
    name: str
    score: str = Field(..., description="Excellent | Strong | Medium | Weak")
    note: str | None = None


class CompanyScoring(BaseModel):
    company: str
    fit_score: int
    dimensions: list[CompanyDimension] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


class FocusTopic(BaseModel):
    topic: str
    priority: str = Field(..., description="High | Medium | Low")
    why: str = Field(..., description="Why this matters for this role/company")
    practice: str = Field(..., description="A concrete way to practice it")


class InterviewPrep(BaseModel):
    """Research briefing to help a candidate prepare for this specific role + company."""

    company_overview: str | None = Field(None, description="What the company does + culture")
    role_overview: str | None = Field(None, description="What this specific post is really about")
    focus_topics: list[FocusTopic] = Field(default_factory=list)
    company_talking_points: list[str] = Field(default_factory=list)
    practice_plan: list[str] = Field(default_factory=list)


PlacementSection = Literal["Summary", "Experience", "Projects", "Education", "Skills", "Achievements"]
PlacementAction = Literal["move", "expand"]
_PLACEMENT_SECTION_BY_KEY = {
    name.lower(): name
    for name in ("Summary", "Experience", "Projects", "Education", "Skills", "Achievements")
}


class PlacementSuggestion(BaseModel):
    """Evidence-grounded suggestion to relocate existing resume content to a section
    that presents it better. Advisory only — nothing is moved automatically."""

    source_section: PlacementSection = Field(..., description="Section where the evidence currently appears")
    target_section: PlacementSection = Field(..., description="Section that would present the evidence more effectively")
    source_text: str = Field(..., description="Exact evidence copied from the submitted resume")
    action: PlacementAction = Field(..., description="Move the item as-is, or expand it into a structured entry")
    recommendation: str = Field(..., description="Concrete step for the owner; nothing is moved automatically")
    reason: str = Field(..., description="Why the destination section is more appropriate")


def _normalize_placement_suggestions(value: object) -> list:
    # Model output can be noisy: normalise section casing and drop malformed,
    # duplicate, or no-op suggestions instead of failing the whole report.
    if not isinstance(value, list):
        return []
    cleaned: list = []
    seen: set = set()
    for item in value:
        if not isinstance(item, dict):
            continue
        source = _PLACEMENT_SECTION_BY_KEY.get(str(item.get("source_section", "")).strip().lower())
        target = _PLACEMENT_SECTION_BY_KEY.get(str(item.get("target_section", "")).strip().lower())
        action = str(item.get("action", "")).strip().lower()
        source_text = str(item.get("source_text", "")).strip()
        recommendation = str(item.get("recommendation", "")).strip()
        reason = str(item.get("reason", "")).strip()
        if not source or not target or source == target:
            continue
        if action not in ("move", "expand"):
            continue
        if not source_text or not recommendation or not reason:
            continue
        key = (source, target, source_text.lower())
        if key in seen:
            continue
        seen.add(key)
        cleaned.append({
            "source_section": source,
            "target_section": target,
            "source_text": source_text,
            "action": action,
            "recommendation": recommendation,
            "reason": reason,
        })
    return cleaned


class AnalysisResult(BaseModel):
    candidate_name: str | None = None
    target_company: str | None = None
    target_role: str | None = None

    # Seniority / level fit between the candidate and the role's level.
    level_fit: str | None = Field(None, description="Underqualified | Right-leveled | Overqualified | Unclear")
    level_fit_note: str | None = None

    # Scores (0-100)
    resume_score: int = Field(..., description="Broader resume content-quality score from 0 to 100")
    ats_score: int = Field(..., description="Extracted-text ATS alignment estimate from 0 to 100; not an employer ATS score")
    experience_match: int
    overall_match: int
    interview_probability: int = Field(..., description="Legacy field name for a directional interview-readiness estimate; not a hiring probability")

    interview_risk: str = Field(..., description="Low | Medium | High")
    referral_ready: bool
    referral_recommendation: str = Field(..., description="e.g. Highly Recommended | Recommended | Not Yet")
    referral_reason: str

    strengths: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    missing_projects: list[str] = Field(default_factory=list)
    bullet_improvements: list[BulletImprovement] = Field(default_factory=list)
    resume_additions: list[ResumeAddition] = Field(default_factory=list)
    placement_suggestions: list[PlacementSuggestion] = Field(
        default_factory=list,
        description="Suggestions to relocate existing evidence to a better section; nothing moves automatically",
    )
    roadmap: list[RoadmapItem] = Field(default_factory=list)
    interview_questions: list[InterviewQuestion] = Field(default_factory=list)
    company_scoring: CompanyScoring | None = None
    interview_prep: InterviewPrep | None = None

    summary: str

    @field_validator("placement_suggestions", mode="before")
    @classmethod
    def _clean_placement_suggestions(cls, value: object) -> list:
        return _normalize_placement_suggestions(value)


class ResumeReview(BaseModel):
    """Job-agnostic resume quality and structure review (no numeric scores)."""

    strengths: list[str] = Field(default_factory=list, description="A few things the resume already does well")
    fixes: list[ResumeAddition] = Field(
        default_factory=list,
        description="Concrete quality/structure fixes by section (add or rewrite), not tied to any job",
    )
    bullet_improvements: list[BulletImprovement] = Field(default_factory=list)
    placement_suggestions: list[PlacementSuggestion] = Field(
        default_factory=list,
        description="Suggestions to relocate existing evidence to a better section; nothing moves automatically",
    )
    summary: str

    @field_validator("placement_suggestions", mode="before")
    @classmethod
    def _clean_placement_suggestions(cls, value: object) -> list:
        return _normalize_placement_suggestions(value)


class CoverLetter(BaseModel):
    """A generated cover letter body: plain text with blank-line-separated paragraphs."""

    body: str


class ReportSummary(BaseModel):
    """Lightweight record used for listings."""

    id: str
    created_at: datetime
    candidate_name: str | None = None
    target_company: str | None = None
    target_role: str | None = None
    overall_match: int | None = None


class AnalysisResponse(BaseModel):
    id: str | None = None
    created_at: datetime
    provider: str | None = None
    result: AnalysisResult
    persisted: bool = True
    is_owner: bool = False
