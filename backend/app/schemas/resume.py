"""Private structured-resume contracts for owner-only editing and rendering."""
from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Annotated, Literal, TypeAlias

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator, model_validator


StableId = Annotated[
    str,
    Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$"),
]
ShortText = Annotated[str, Field(min_length=1, max_length=200)]
BodyText = Annotated[str, Field(min_length=1, max_length=2000)]
ResumeTemplateVersion: TypeAlias = Literal["standard-v1", "standard-v2"]


class StrictResumeModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ResumeSection(str, Enum):
    SUMMARY = "summary"
    EDUCATION = "education"
    EXPERIENCE = "experience"
    PROJECTS = "projects"
    ACHIEVEMENTS = "achievements"
    SKILLS = "skills"


class ProposalOperation(str, Enum):
    ADD = "add"
    REPLACE = "replace"
    REMOVE = "remove"


class ProposalGrounding(str, Enum):
    SOURCE_GROUNDED = "source_grounded"
    REQUIRES_EVIDENCE = "requires_evidence"


class ProposalDecisionState(str, Enum):
    PENDING = "pending"
    APPLIED = "applied"
    EDITED = "edited"
    REJECTED = "rejected"


class ResumeLink(StrictResumeModel):
    id: StableId
    label: ShortText
    url: HttpUrl


class ResumeContact(StrictResumeModel):
    full_name: ShortText
    email: Annotated[str, Field(min_length=3, max_length=254)] | None = None
    phone: Annotated[str, Field(min_length=3, max_length=40)] | None = None
    location: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    links: list[ResumeLink] = Field(default_factory=list, max_length=8)

    @field_validator("email")
    @classmethod
    def validate_email_shape(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        local, separator, domain = value.rpartition("@")
        if not separator or not local or "." not in domain:
            raise ValueError("email must contain a local part and domain")
        return value


class ResumeBullet(StrictResumeModel):
    id: StableId
    text: BodyText


class ResumeExperience(StrictResumeModel):
    id: StableId
    organization: ShortText | None = None
    title: ShortText
    title_bold: bool = False
    location: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    start_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    end_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    bullets: list[ResumeBullet] = Field(default_factory=list, max_length=20)


class ResumeEducation(StrictResumeModel):
    id: StableId
    institution: ShortText
    credential: ShortText
    location: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    start_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    end_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    details: list[ResumeBullet] = Field(default_factory=list, max_length=10)


class ResumeProject(StrictResumeModel):
    id: StableId
    name: ShortText
    summary: Annotated[str, Field(min_length=1, max_length=1000)] | None = None
    links: list[ResumeLink] = Field(default_factory=list, max_length=5)
    technologies: list[Annotated[str, Field(min_length=1, max_length=80)]] = Field(
        default_factory=list,
        max_length=30,
    )
    bullets: list[ResumeBullet] = Field(default_factory=list, max_length=20)


class ResumeAchievement(StrictResumeModel):
    id: StableId
    text: BodyText
    url: HttpUrl | None = None


class ResumeSkillGroup(StrictResumeModel):
    id: StableId
    label: ShortText
    skills: list[Annotated[str, Field(min_length=1, max_length=80)]] = Field(
        default_factory=list,
        max_length=50,
    )


class StructuredResume(StrictResumeModel):
    schema_version: Literal["1"] = "1"
    contact: ResumeContact
    summary: Annotated[str, Field(min_length=1, max_length=2000)] | None = None
    education: list[ResumeEducation] = Field(default_factory=list, max_length=10)
    experience: list[ResumeExperience] = Field(default_factory=list, max_length=20)
    projects: list[ResumeProject] = Field(default_factory=list, max_length=20)
    achievements: list[ResumeAchievement] = Field(default_factory=list, max_length=30)
    skills: list[ResumeSkillGroup] = Field(default_factory=list, max_length=20)
    section_order: list[ResumeSection] = Field(
        default_factory=lambda: [
            ResumeSection.SUMMARY,
            ResumeSection.EDUCATION,
            ResumeSection.EXPERIENCE,
            ResumeSection.PROJECTS,
            ResumeSection.ACHIEVEMENTS,
            ResumeSection.SKILLS,
        ],
        min_length=1,
        max_length=6,
    )

    @field_validator("section_order")
    @classmethod
    def reject_duplicate_sections(cls, value: list[ResumeSection]) -> list[ResumeSection]:
        if len(value) != len(set(value)):
            raise ValueError("section_order cannot contain duplicates")
        return value


class ResumeProposalTarget(StrictResumeModel):
    section: ResumeSection
    entry_id: StableId | None = None
    item_id: StableId | None = None
    field_name: Annotated[
        str,
        Field(min_length=1, max_length=64, pattern=r"^[a-z][a-z0-9_]*$"),
    ]


class ResumeProposal(StrictResumeModel):
    id: StableId
    target: ResumeProposalTarget
    operation: ProposalOperation
    proposed_text: BodyText | None = None
    original_text: Annotated[str, Field(min_length=1, max_length=2000)] | None = None
    reason: BodyText
    grounding: ProposalGrounding
    source_reference: Annotated[str, Field(min_length=1, max_length=1000)] | None = None
    job_reference: Annotated[str, Field(min_length=1, max_length=1000)] | None = None

    @model_validator(mode="after")
    def require_text_for_content_changes(self) -> "ResumeProposal":
        if self.operation != ProposalOperation.REMOVE and self.proposed_text is None:
            raise ValueError("proposed_text is required for add and replace proposals")
        return self


class ResumeProposalDecision(StrictResumeModel):
    proposal_id: StableId
    state: ProposalDecisionState
    edited_text: BodyText | None = None
    evidence_note: Annotated[str, Field(min_length=1, max_length=2000)] | None = None
    evidence_url: HttpUrl | None = None

    @model_validator(mode="after")
    def require_text_for_edited_decision(self) -> "ResumeProposalDecision":
        if self.state == ProposalDecisionState.EDITED and self.edited_text is None:
            raise ValueError("edited_text is required when a proposal is edited")
        return self


class ResumeEditorDocument(StrictResumeModel):
    status: Literal["ready", "source_required"]
    resume_id: StableId | None = None
    report_id: StableId | None = None
    template_version: ResumeTemplateVersion = "standard-v2"
    version: int = Field(default=1, ge=1)
    source_data: StructuredResume | None = None
    document: StructuredResume | None = None
    proposals: list[ResumeProposal] = Field(default_factory=list, max_length=200)
    decisions: list[ResumeProposalDecision] = Field(default_factory=list, max_length=200)

    @model_validator(mode="after")
    def validate_status_payload(self) -> "ResumeEditorDocument":
        if self.status == "ready":
            if self.resume_id is None or self.source_data is None or self.document is None:
                raise ValueError("ready editor documents require a resume ID and resume data")
        elif (
            self.report_id is None
            or self.resume_id is not None
            or any(value is not None for value in (self.source_data, self.document))
        ):
            raise ValueError("source_required documents require a report ID and no resume data")
        return self


class ManualResumeCreateRequest(StrictResumeModel):
    full_name: ShortText

    @field_validator("full_name")
    @classmethod
    def normalize_full_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value:
            raise ValueError("full_name cannot be blank")
        return value


class ManualResumeSummary(StrictResumeModel):
    id: StableId
    full_name: ShortText
    updated_at: datetime


class ResumeJobGuidanceRequest(StrictResumeModel):
    document: StructuredResume
    jd_text: Annotated[str, Field(min_length=30, max_length=50_000)] | None = None
    jd_url: HttpUrl | None = None

    @model_validator(mode="after")
    def require_one_job_source(self) -> "ResumeJobGuidanceRequest":
        if self.jd_text is not None:
            self.jd_text = self.jd_text.strip() or None
        if (self.jd_text is None) == (self.jd_url is None):
            raise ValueError("Provide exactly one job description source")
        return self


class ResumeDocumentSaveRequest(StrictResumeModel):
    document: StructuredResume
    decisions: list[ResumeProposalDecision] = Field(default_factory=list, max_length=200)
    base_version: int = Field(ge=1)
    # Accepted temporarily for compatibility with clients that previously sent
    # confirmation on every save. PDF downloads still require confirmation.
    truthfulness_confirmed: Literal[True] | None = None


class ResumePreviewRequest(StrictResumeModel):
    document: StructuredResume
    decisions: list[ResumeProposalDecision] = Field(default_factory=list, max_length=200)


class ResumeRenderRequest(ResumePreviewRequest):
    truthfulness_confirmed: Literal[True]


class ResumeRenderMetadata(StrictResumeModel):
    filename: Annotated[str, Field(min_length=5, max_length=240)]
    page_count: int = Field(ge=1, le=2)
    template_version: ResumeTemplateVersion = "standard-v2"
    warning: Literal["two_pages"] | None = None


class ExtractedResumeLink(StrictResumeModel):
    label: ShortText
    url: HttpUrl


class ExtractedResumeContact(StrictResumeModel):
    full_name: ShortText
    email: Annotated[str, Field(min_length=3, max_length=254)] | None = None
    phone: Annotated[str, Field(min_length=3, max_length=40)] | None = None
    location: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    links: list[ExtractedResumeLink] = Field(default_factory=list, max_length=8)

    @field_validator("email")
    @classmethod
    def validate_email_shape(cls, value: str | None) -> str | None:
        return ResumeContact.validate_email_shape(value)


class ExtractedResumeExperience(StrictResumeModel):
    organization: ShortText | None = None
    title: ShortText
    location: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    start_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    end_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    bullets: list[BodyText] = Field(default_factory=list, max_length=20)


class ExtractedResumeEducation(StrictResumeModel):
    institution: ShortText
    credential: ShortText
    location: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    start_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    end_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    details: list[BodyText] = Field(default_factory=list, max_length=10)


class ExtractedResumeProject(StrictResumeModel):
    name: ShortText
    summary: Annotated[str, Field(min_length=1, max_length=1000)] | None = None
    links: list[ExtractedResumeLink] = Field(default_factory=list, max_length=5)
    technologies: list[Annotated[str, Field(min_length=1, max_length=80)]] = Field(
        default_factory=list,
        max_length=30,
    )
    bullets: list[BodyText] = Field(default_factory=list, max_length=20)


class ExtractedResumeAchievement(StrictResumeModel):
    text: BodyText
    url: HttpUrl | None = None


class ExtractedResumeSkillGroup(StrictResumeModel):
    label: ShortText
    skills: list[Annotated[str, Field(min_length=1, max_length=80)]] = Field(
        default_factory=list,
        max_length=50,
    )


class ExtractedStructuredResume(StrictResumeModel):
    schema_version: Literal["1"] = "1"
    contact: ExtractedResumeContact
    summary: Annotated[str, Field(min_length=1, max_length=2000)] | None = None
    education: list[ExtractedResumeEducation] = Field(default_factory=list, max_length=10)
    experience: list[ExtractedResumeExperience] = Field(default_factory=list, max_length=20)
    projects: list[ExtractedResumeProject] = Field(default_factory=list, max_length=20)
    achievements: list[ExtractedResumeAchievement] = Field(default_factory=list, max_length=30)
    skills: list[ExtractedResumeSkillGroup] = Field(default_factory=list, max_length=20)
    section_order: list[ResumeSection] = Field(
        default_factory=lambda: [
            ResumeSection.SUMMARY,
            ResumeSection.EDUCATION,
            ResumeSection.EXPERIENCE,
            ResumeSection.PROJECTS,
            ResumeSection.ACHIEVEMENTS,
            ResumeSection.SKILLS,
        ],
        min_length=1,
        max_length=6,
    )

    @field_validator("section_order")
    @classmethod
    def reject_duplicate_sections(cls, value: list[ResumeSection]) -> list[ResumeSection]:
        return StructuredResume.reject_duplicate_sections(value)

    @model_validator(mode="after")
    def require_substantive_source_content(self) -> "ExtractedStructuredResume":
        if not any(
            (
                self.summary,
                self.education,
                self.experience,
                self.projects,
                self.achievements,
                self.skills,
            )
        ):
            raise ValueError("source resume must contain at least one substantive section")
        return self


class ExtractedProposalTarget(StrictResumeModel):
    section: ResumeSection
    entry_index: int | None = Field(default=None, ge=0)
    item_index: int | None = Field(default=None, ge=0)
    field_name: Annotated[
        str,
        Field(min_length=1, max_length=64, pattern=r"^[a-z][a-z0-9_]*$"),
    ]


class ExtractedResumeProposal(StrictResumeModel):
    target: ExtractedProposalTarget
    operation: ProposalOperation
    proposed_text: BodyText | None = None
    original_text: Annotated[str, Field(min_length=1, max_length=2000)] | None = None
    reason: BodyText
    grounding: ProposalGrounding
    source_reference: Annotated[str, Field(min_length=1, max_length=1000)] | None = None
    job_reference: Annotated[str, Field(min_length=1, max_length=1000)] | None = None

    @model_validator(mode="after")
    def validate_grounding_and_change(self) -> "ExtractedResumeProposal":
        if self.operation != ProposalOperation.REMOVE and self.proposed_text is None:
            raise ValueError("proposed_text is required for add and replace proposals")
        if self.grounding == ProposalGrounding.SOURCE_GROUNDED and self.source_reference is None:
            raise ValueError("source-grounded proposals require a source_reference")
        if self.grounding == ProposalGrounding.REQUIRES_EVIDENCE and self.job_reference is None:
            raise ValueError("evidence-required proposals require a job_reference")
        return self


class PrivateResumeExtraction(StrictResumeModel):
    resume: ExtractedStructuredResume
    proposals: list[ExtractedResumeProposal] = Field(default_factory=list, max_length=200)

