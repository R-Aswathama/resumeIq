"""Pydantic schemas describing the readiness report (API contract + LLM output shape)."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator
from app.schemas.evidence import RequirementEvidenceReport, SourceCitation
from app.schemas.resume import ResumeProposal, StructuredResume


class BulletImprovement(BaseModel):
    original: str
    improved: str
    reason: str | None = None


EvidenceSource = Literal["resume", "job_description", "user_input", "inference"]
SuggestionCategory = Literal[
    "missing_skill",
    "keyword",
    "resume_bullet",
    "summary",
    "cover_letter",
    "job_fit",
]
SuggestionPriority = Literal["high", "medium", "low"]
SuggestionVerificationStatus = Literal["verified", "needs_review", "rejected", "unverified"]


class SuggestionEvidence(BaseModel):
    """A small, user-visible pointer to the source supporting a recommendation.

    The source documents themselves are deliberately not copied into telemetry or
    evaluator logs.  ``excerpt`` is only returned in the report the candidate is
    already allowed to see.
    """

    source: EvidenceSource
    locator: str = Field(min_length=1, max_length=160)
    excerpt: str | None = Field(default=None, max_length=500)
    citation: SourceCitation | None = None


class QualitySuggestion(BaseModel):
    """A normalized recommendation produced from the public analysis result."""

    id: str = Field(min_length=1, max_length=96)
    category: SuggestionCategory
    text: str = Field(min_length=1, max_length=1600)
    reason: str = Field(min_length=1, max_length=1200)
    evidence: list[SuggestionEvidence] = Field(default_factory=list, max_length=5)
    priority: SuggestionPriority = "medium"
    confidence: float = Field(ge=0, le=1)
    requirement_ids: list[str] = Field(default_factory=list, max_length=3)
    citation_status: Literal["model_selected", "server_matched", "needs_review", "unavailable"] | None = None


class SuggestionEvaluation(BaseModel):
    """Concise evaluation results, never evaluator reasoning or source documents."""

    groundedness: int = Field(ge=0, le=100)
    role_relevance: int = Field(ge=0, le=100)
    actionability: int = Field(ge=0, le=100)
    clarity: int = Field(ge=0, le=100)
    hallucination_risk: int = Field(ge=0, le=100)
    passed: bool
    flags: list[str] = Field(default_factory=list, max_length=12)
    explanation: str = Field(min_length=1, max_length=500)


class EvaluatedSuggestion(BaseModel):
    suggestion: QualitySuggestion
    evaluation: SuggestionEvaluation
    verification_status: SuggestionVerificationStatus


class SuggestionQualitySummary(BaseModel):
    """Report-level quality state used when an evaluator is unavailable."""

    status: Literal["verified", "partially_verified", "unverified"] = "unverified"
    evaluator: Literal["deterministic", "azure_openai", "unavailable"] = "unavailable"
    evaluation_latency_ms: int | None = Field(default=None, ge=0)
    evaluated_count: int = Field(default=0, ge=0)
    verified_count: int = Field(default=0, ge=0)
    needs_review_count: int = Field(default=0, ge=0)
    rejected_count: int = Field(default=0, ge=0)
    unverified_count: int = Field(default=0, ge=0)


class SuggestionEvaluationItem(BaseModel):
    """Provider-facing JSON record. The provider only returns scores and flags."""

    id: str = Field(min_length=1, max_length=96)
    groundedness: int = Field(ge=0, le=100)
    role_relevance: int = Field(ge=0, le=100)
    actionability: int = Field(ge=0, le=100)
    clarity: int = Field(ge=0, le=100)
    hallucination_risk: int = Field(ge=0, le=100)
    passed: bool
    flags: list[str] = Field(default_factory=list, max_length=12)
    explanation: str = Field(min_length=1, max_length=500)


class SuggestionEvaluationBatch(BaseModel):
    evaluations: list[SuggestionEvaluationItem] = Field(default_factory=list, max_length=40)


class ResumeAddition(BaseModel):
    section: str = Field(..., description="Where it goes: Summary | Skills | Experience | Projects | Education")
    add: str = Field(..., description="Concrete thing to add — a bullet, keyword line, metric, or section")
    reason: str = Field(..., description="Why it makes the resume a better fit for THIS job")


class VaultRemediation(BaseModel):
    """A missing JD requirement substantiated by the candidate's Career Vault."""

    missing_skill: str = Field(..., description="Missing JD skill or competency found in Career Vault")
    section: str = Field(default="experience", description="Target resume section: experience | projects | skills")
    entry_title: str = Field(default="Career Vault Highlight", description="Company or project heading in Career Vault")
    bullet: str = Field(..., description="Drop-in resume bullet grounded strictly in Career Vault notes")
    vault_excerpt: str = Field(default="", description="Matching excerpt from Career Vault")
    estimated_ats_gain: int | None = Field(default=None, ge=0, le=20)
    reason: str = Field(default="", description="Why incorporating this Vault highlight closes the gap")


ApplicationReadinessStatus = Literal["ready", "strategic_apply", "blocked"]


class ApplicationReadiness(BaseModel):
    """'Should I Apply?' deterministic Must-Have vs Preferred blocker triage (#88)."""

    status: ApplicationReadinessStatus
    must_haves_total: int = Field(default=0, ge=0)
    must_haves_matched: int = Field(default=0, ge=0)
    preferred_total: int = Field(default=0, ge=0)
    preferred_matched: int = Field(default=0, ge=0)
    blockers: list[str] = Field(default_factory=list)
    preferred_gaps: list[str] = Field(default_factory=list)
    guidance: str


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
    potential_score: int | None = Field(
        default=None,
        ge=0,
        le=100,
        description="Projected ATS alignment score if verified Career Vault evidence is added to the resume",
    )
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
    vault_remediations: list[VaultRemediation] = Field(
        default_factory=list,
        description="Missing JD skills substantiated by Career Vault entries with drop-in bullets",
    )
    placement_suggestions: list[PlacementSuggestion] = Field(
        default_factory=list,
        description="Suggestions to relocate existing evidence to a better section; nothing moves automatically",
    )
    roadmap: list[RoadmapItem] = Field(default_factory=list)
    interview_questions: list[InterviewQuestion] = Field(default_factory=list)
    company_scoring: CompanyScoring | None = None
    interview_prep: InterviewPrep | None = None

    # Populated after the primary recommendation generator returns.  Older
    # stored reports intentionally default to an empty, unverified state.
    evaluated_suggestions: list[EvaluatedSuggestion] = Field(default_factory=list)
    suggestion_quality: SuggestionQualitySummary = Field(default_factory=SuggestionQualitySummary)
    requirement_evidence: RequirementEvidenceReport | None = None
    application_readiness: ApplicationReadiness | None = None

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
    vault_story_used: str | None = None


class OutreachKit(BaseModel):
    """A generated recruiter outreach suite with tailored messages across channels."""

    linkedin_connection_note: str
    linkedin_inmail: str
    email_subject: str
    cold_email_body: str
    follow_up_email_body: str
    search_query_linkedin: str
    vault_story_used: str | None = None


class ReportSummary(BaseModel):
    """Lightweight record used for listings."""

    id: str
    created_at: datetime
    candidate_name: str | None = None
    target_company: str | None = None
    target_role: str | None = None
    overall_match: int | None = None
    tags: list[str] = Field(default_factory=list)


class ReportClaimRequest(BaseModel):
    result: AnalysisResult
    candidate_name: str | None = None
    target_company: str | None = None
    target_role: str | None = None
    resume_filename: str | None = None
    resume_text: str | None = None
    overall_match: int | None = None
    provider: str | None = None
    structured_resume: StructuredResume | None = None
    proposals: list[ResumeProposal] | None = None


class AnalysisResponse(BaseModel):
    id: str | None = None
    created_at: datetime
    provider: str | None = None
    result: AnalysisResult
    persisted: bool = True
    is_owner: bool = False
    structured_resume: StructuredResume | None = None
    proposals: list[ResumeProposal] | None = None


