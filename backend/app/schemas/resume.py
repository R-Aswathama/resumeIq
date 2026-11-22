"""Private structured-resume contracts for owner-only editing and rendering."""
from __future__ import annotations

from datetime import datetime
from enum import Enum
import math
from typing import Annotated, Literal, TypeAlias

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator, model_serializer, model_validator


RESUME_DISPLAY_NAME_MAX_LENGTH = 120


StableId = Annotated[
    str,
    Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$"),
]
CustomSectionId = Annotated[
    str,
    Field(min_length=8, max_length=64, pattern=r"^custom-[A-Za-z0-9][A-Za-z0-9_-]*$"),
]
ShortText = Annotated[str, Field(min_length=1, max_length=200)]
BodyText = Annotated[str, Field(min_length=1, max_length=2000)]
ResumeTemplateVersion: TypeAlias = Literal[
    "standard-v2",
    "compact-v1",
    "student-v1",
    "professional-style-v2",
    "compact-style-v2",
    "student-style-v2",
]
ResumeTemplateId: TypeAlias = Literal["professional", "compact", "student"]
ResumeFontFamily: TypeAlias = Literal["lato", "source-sans", "libertinus"]
ResumeDensity: TypeAlias = Literal["compact", "balanced", "spacious"]
ResumeMarginPreset: TypeAlias = Literal["narrow", "standard"]
ResumeMargin: TypeAlias = ResumeMarginPreset | float | int
MIN_RESUME_MARGIN_IN = 0.40
MAX_RESUME_MARGIN_IN = 0.85
ResumeHeadingStyle: TypeAlias = Literal["ruled", "clean"]
ResumeAccentColor: TypeAlias = Literal["black", "navy", "teal", "slate", "forest"]
ResumeHeaderAlignment: TypeAlias = Literal["center", "left"]
ResumeFontSizePreset: TypeAlias = Literal["small", "medium", "large"]
ResumeFontSize: TypeAlias = ResumeFontSizePreset | float | int
MIN_RESUME_FONT_SIZE_PT = 8.5
MAX_RESUME_FONT_SIZE_PT = 13.0

_STYLE_OVERRIDE_FIELDS = (
    "font_family",
    "density",
    "margin",
    "heading_style",
    "accent_color",
    "contact_icons",
    "header_alignment",
    "font_size",
)


class StrictResumeModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ResumeStyleOverrides(StrictResumeModel):
    """Only explicitly selected values override the immutable layout."""

    style_revision: Literal["style-v2"] | None = None
    font_family: ResumeFontFamily | None = None
    density: ResumeDensity | None = None
    margin: ResumeMargin | None = None
    heading_style: ResumeHeadingStyle | None = None
    accent_color: ResumeAccentColor | None = None
    contact_icons: bool | None = None
    header_alignment: ResumeHeaderAlignment | None = None
    font_size: ResumeFontSize | None = None

    @field_validator("margin", mode="before")
    @classmethod
    def validate_margin(cls, value: object) -> ResumeMargin | None:
        if value is None:
            return None
        if isinstance(value, bool):
            raise ValueError("margin must be a supported preset or numeric inch value")
        if isinstance(value, str):
            if value in ("narrow", "standard"):
                return value
            raise ValueError("margin must be a supported preset or numeric inch value")
        if isinstance(value, (int, float)):
            num = float(value)
            if not math.isfinite(num) or num < MIN_RESUME_MARGIN_IN - 1e-9 or num > MAX_RESUME_MARGIN_IN + 1e-9:
                raise ValueError("margin must be between 0.40 and 0.85 in")
            if abs(num * 20 - round(num * 20)) > 1e-9:
                raise ValueError("margin must use 0.05in increments")
            return round(round(num * 20) / 20, 2)
        raise ValueError("margin must be a supported preset or numeric inch value")

    @field_validator("font_size", mode="before")
    @classmethod
    def validate_font_size(cls, value: object) -> ResumeFontSize | None:
        if value is None:
            return None
        if isinstance(value, bool):
            raise ValueError("font_size must be a supported preset or numeric pt value")
        if isinstance(value, str):
            if value in ("small", "medium", "large"):
                return value
            raise ValueError("font_size must be a supported preset or numeric pt value")
        if isinstance(value, (int, float)):
            num = float(value)
            if not math.isfinite(num) or num < MIN_RESUME_FONT_SIZE_PT or num > MAX_RESUME_FONT_SIZE_PT:
                raise ValueError("font_size must be between 8.5 and 13 pt")
            if abs(num * 2 - round(num * 2)) > 1e-9:
                raise ValueError("font_size must use 0.5pt increments")
            snapped = round(num * 2) / 2
            return int(snapped) if snapped.is_integer() else snapped
        raise ValueError("font_size must be a supported preset or numeric pt value")

    @model_validator(mode="after")
    def validate_revision_for_overrides(self) -> "ResumeStyleOverrides":
        has_overrides = any(getattr(self, field) is not None for field in _STYLE_OVERRIDE_FIELDS)
        if has_overrides and self.style_revision is None:
            raise ValueError("style overrides require style_revision='style-v2'")
        return self

    @model_serializer(mode="wrap")
    def serialize_overrides(self, handler):
        return {key: value for key, value in handler(self).items() if value is not None}


ResumeStyleOptions = ResumeStyleOverrides


class ResumePresentation(StrictResumeModel):
    template_id: ResumeTemplateId
    style_options: ResumeStyleOverrides = Field(default_factory=ResumeStyleOverrides)


class ResumeSection(str, Enum):
    SUMMARY = "summary"
    EDUCATION = "education"
    EXPERIENCE = "experience"
    PROJECTS = "projects"
    ACHIEVEMENTS = "achievements"
    SKILLS = "skills"


class ResumeSectionType(str, Enum):
    SUMMARY = "summary"
    EDUCATION = "education"
    EXPERIENCE = "experience"
    PROJECTS = "projects"
    ACHIEVEMENTS = "achievements"
    SKILLS = "skills"
    CUSTOM = "custom"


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
    gpa: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    honors: list[ShortText] = Field(default_factory=list, max_length=10)
    coursework: list[ShortText] = Field(default_factory=list, max_length=30)
    links: list[ResumeLink] = Field(default_factory=list, max_length=5)
    details: list[ResumeBullet] = Field(default_factory=list, max_length=10)


class ResumeProject(StrictResumeModel):
    id: StableId
    name: ShortText
    subtitle: ShortText | None = None
    location: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    start_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    end_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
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


class ResumeCustomEntry(StrictResumeModel):
    id: StableId
    heading: ShortText | None = None
    subheading: ShortText | None = None
    location: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    start_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    end_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    description: BodyText | None = None
    links: list[ResumeLink] = Field(default_factory=list, max_length=5)
    bullets: list[ResumeBullet] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def require_meaningful_content(self) -> "ResumeCustomEntry":
        if not any((self.heading, self.subheading, self.description, self.links, self.bullets)):
            raise ValueError("custom section entries require meaningful content")
        return self


class ResumeCustomSection(StrictResumeModel):
    id: CustomSectionId
    entries: list[ResumeCustomEntry] = Field(default_factory=list, max_length=20)


class ResumeSectionLayout(StrictResumeModel):
    section_id: StableId
    section_type: ResumeSectionType
    title: Annotated[str, Field(max_length=200)] = ""
    visible: bool = True

    @model_validator(mode="after")
    def validate_section_identity(self) -> "ResumeSectionLayout":
        built_in_ids = {section.value for section in ResumeSection}
        if self.section_type == ResumeSectionType.CUSTOM:
            if self.section_id in built_in_ids or not self.section_id.startswith("custom-"):
                raise ValueError("custom layout items require a custom section ID")
        elif self.section_id != self.section_type.value:
            raise ValueError("built-in layout IDs must match their section type")
        return self


_DEFAULT_SECTION_TITLES = {
    ResumeSection.SUMMARY: "Summary",
    ResumeSection.EDUCATION: "Education",
    ResumeSection.EXPERIENCE: "Experience",
    ResumeSection.PROJECTS: "Projects",
    ResumeSection.ACHIEVEMENTS: "Achievements",
    ResumeSection.SKILLS: "Skills",
}


def default_section_layout(order: list[ResumeSection] | None = None) -> list[ResumeSectionLayout]:
    ordered = list(order or [])
    for section in ResumeSection:
        if section not in ordered:
            ordered.append(section)
    return [
        ResumeSectionLayout(
            section_id=section.value,
            section_type=ResumeSectionType(section.value),
            title=_DEFAULT_SECTION_TITLES[section],
        )
        for section in ordered
    ]


class StructuredResume(StrictResumeModel):
    schema_version: Literal["2"] = "2"
    contact: ResumeContact
    summary: Annotated[str, Field(min_length=1, max_length=2000)] | None = None
    education: list[ResumeEducation] = Field(default_factory=list, max_length=10)
    experience: list[ResumeExperience] = Field(default_factory=list, max_length=20)
    projects: list[ResumeProject] = Field(default_factory=list, max_length=20)
    achievements: list[ResumeAchievement] = Field(default_factory=list, max_length=30)
    skills: list[ResumeSkillGroup] = Field(default_factory=list, max_length=20)
    custom_sections: list[ResumeCustomSection] = Field(default_factory=list, max_length=8)
    section_layout: list[ResumeSectionLayout] = Field(default_factory=list, max_length=14)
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

    @model_validator(mode="after")
    def validate_layout(self) -> "StructuredResume":
        if not self.section_layout:
            if self.custom_sections:
                raise ValueError("schema version 2 requires section_layout")
            self.section_layout = default_section_layout(self.section_order)

        layout_ids = [item.section_id for item in self.section_layout]
        if len(layout_ids) != len(set(layout_ids)):
            raise ValueError("section_layout cannot contain duplicate IDs")

        built_in_ids = {section.value for section in ResumeSection}
        layout_built_ins = {
            item.section_id
            for item in self.section_layout
            if item.section_type != ResumeSectionType.CUSTOM
        }
        if layout_built_ins != built_in_ids:
            raise ValueError("section_layout must contain every built-in section exactly once")

        custom_ids = {section.id for section in self.custom_sections}
        if len(custom_ids) != len(self.custom_sections):
            raise ValueError("custom_sections cannot contain duplicate IDs")
        layout_custom_ids = {
            item.section_id
            for item in self.section_layout
            if item.section_type == ResumeSectionType.CUSTOM
        }
        if layout_custom_ids != custom_ids:
            raise ValueError("section_layout custom IDs must match custom_sections")

        self.section_order = [
            ResumeSection(item.section_type.value)
            for item in self.section_layout
            if item.section_type != ResumeSectionType.CUSTOM
        ]
        return self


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
    presentation: ResumePresentation | None = None
    version: int = Field(default=1, ge=1)
    source_data: StructuredResume | None = None
    document: StructuredResume | None = None
    proposals: list[ResumeProposal] = Field(default_factory=list, max_length=200)
    decisions: list[ResumeProposalDecision] = Field(default_factory=list, max_length=200)
    cover_letter: str | None = None
    display_name: str | None = None

    @model_serializer(mode="wrap")
    def serialize_optional_display_name(self, handler):
        data = handler(self)
        if self.display_name is None:
            data.pop("display_name", None)
        return data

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
    full_name: ShortText | None = None
    document: StructuredResume | None = None

    @model_validator(mode="after")
    def validate_name_or_document(self) -> ManualResumeCreateRequest:
        if not self.document and not (self.full_name and self.full_name.strip()):
            raise ValueError("full_name cannot be blank")
        if self.full_name:
            self.full_name = " ".join(self.full_name.split())
        return self


class GuestResumeDocument(StrictResumeModel):
    """Response for the unauthenticated create/import flow: never persisted."""

    template_version: ResumeTemplateVersion = "standard-v2"
    document: StructuredResume
    presentation: ResumePresentation


class ManualResumeSummary(StrictResumeModel):
    id: StableId
    full_name: ShortText
    display_name: Annotated[str, Field(min_length=1, max_length=RESUME_DISPLAY_NAME_MAX_LENGTH)]
    updated_at: datetime
    tags: list[str] = Field(default_factory=list)


WORKSPACE_MAX_TAGS = 12
WORKSPACE_TAG_MAX_LENGTH = 24


def normalize_workspace_tags(values: list[str] | None) -> list[str]:
    if not values:
        return []
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in values:
        if not isinstance(raw, str):
            continue
        if any(ord(ch) < 32 for ch in raw):
            raise ValueError("tags cannot contain control characters")
        tag = "-".join(raw.strip().lstrip("#").lower().split())[:WORKSPACE_TAG_MAX_LENGTH].strip("-")
        if not tag or tag in seen:
            continue
        seen.add(tag)
        cleaned.append(tag)
        if len(cleaned) >= WORKSPACE_MAX_TAGS:
            break
    return cleaned


class WorkspaceTagsUpdateRequest(StrictResumeModel):
    tags: Annotated[list[str], Field(max_length=WORKSPACE_MAX_TAGS)]

    @field_validator("tags")
    @classmethod
    def validate_tags(cls, value: list[str]) -> list[str]:
        return normalize_workspace_tags(value)


class WorkspaceTagsResponse(StrictResumeModel):
    id: StableId
    tags: list[str] = Field(default_factory=list)
    updated_at: datetime | None = None


class ResumeDisplayNameUpdateRequest(StrictResumeModel):
    display_name: Annotated[str, Field(min_length=1, max_length=RESUME_DISPLAY_NAME_MAX_LENGTH)]

    @field_validator("display_name")
    @classmethod
    def normalize_display_name(cls, value: str) -> str:
        if any(ord(character) < 32 for character in value):
            raise ValueError("resume name cannot contain control characters")
        normalized = " ".join(value.split())
        if not normalized:
            raise ValueError("resume name cannot be empty")
        return normalized


class ResumeDisplayNameResponse(StrictResumeModel):
    id: StableId
    display_name: Annotated[str, Field(min_length=1, max_length=RESUME_DISPLAY_NAME_MAX_LENGTH)]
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


class ResumeReviewRequest(StrictResumeModel):
    document: StructuredResume


class CoverLetterRequest(StrictResumeModel):
    document: StructuredResume
    jd_text: Annotated[str, Field(min_length=30, max_length=50_000)] | None = None
    jd_url: HttpUrl | None = None
    tone: Literal["formal", "conversational"] = "formal"
    length: Literal["short", "medium", "long"] = "medium"
    use_vault: bool = True
    vault_text: Annotated[str, Field(max_length=50_000)] | None = None

    @model_validator(mode="after")
    def require_one_job_source(self) -> "CoverLetterRequest":
        if self.jd_text is not None:
            self.jd_text = self.jd_text.strip() or None
        if (self.jd_text is None) == (self.jd_url is None):
            raise ValueError("Provide exactly one job description source")
        return self


class ReportCoverLetterRequest(StrictResumeModel):
    document: StructuredResume | None = None
    jd_text: Annotated[str, Field(min_length=30, max_length=50_000)] | None = None
    jd_url: HttpUrl | None = None
    tone: Literal["formal", "conversational"] = "formal"
    length: Literal["short", "medium", "long"] = "medium"
    use_vault: bool = True
    vault_text: Annotated[str, Field(max_length=50_000)] | None = None

    @model_validator(mode="after")
    def require_one_job_source(self) -> "ReportCoverLetterRequest":
        if self.jd_text is not None:
            self.jd_text = self.jd_text.strip() or None
        if (self.jd_text is None) == (self.jd_url is None):
            raise ValueError("Provide exactly one job description source")
        return self


class OutreachRequest(StrictResumeModel):
    document: StructuredResume
    jd_text: Annotated[str, Field(min_length=30, max_length=50_000)] | None = None
    jd_url: HttpUrl | None = None
    recipient_role: Literal["recruiter", "hiring_manager", "alumni_peer"] = "recruiter"
    use_vault: bool = True
    vault_text: Annotated[str, Field(max_length=50_000)] | None = None

    @model_validator(mode="after")
    def require_one_job_source(self) -> "OutreachRequest":
        if self.jd_text is not None:
            self.jd_text = self.jd_text.strip() or None
        if (self.jd_text is None) == (self.jd_url is None):
            raise ValueError("Provide exactly one job description source")
        return self


class ReportOutreachRequest(StrictResumeModel):
    document: StructuredResume | None = None
    jd_text: Annotated[str, Field(min_length=30, max_length=50_000)] | None = None
    jd_url: HttpUrl | None = None
    recipient_role: Literal["recruiter", "hiring_manager", "alumni_peer"] = "recruiter"
    use_vault: bool = True
    vault_text: Annotated[str, Field(max_length=50_000)] | None = None

    @model_validator(mode="after")
    def require_one_job_source(self) -> "ReportOutreachRequest":
        if self.jd_text is not None:
            self.jd_text = self.jd_text.strip() or None
        if (self.jd_text is None) == (self.jd_url is None):
            raise ValueError("Provide exactly one job description source")
        return self


class CoverLetterSaveRequest(StrictResumeModel):
    body: Annotated[str, Field(max_length=20_000)] = ""


class LinkSavedResumeRequest(StrictResumeModel):
    resume_id: str = Field(min_length=1)


class ResumeDocumentSaveRequest(StrictResumeModel):
    document: StructuredResume
    presentation: ResumePresentation | None = None
    decisions: list[ResumeProposalDecision] = Field(default_factory=list, max_length=200)
    base_version: int = Field(ge=1)
    # Accepted temporarily for compatibility with clients that previously sent
    # confirmation on every save. PDF downloads still require confirmation.
    truthfulness_confirmed: Literal[True] | None = None


class ResumePreviewRequest(StrictResumeModel):
    document: StructuredResume
    presentation: ResumePresentation | None = None
    decisions: list[ResumeProposalDecision] = Field(default_factory=list, max_length=200)


class ResumeRenderRequest(ResumePreviewRequest):
    truthfulness_confirmed: Literal[True]


class ResumeRenderMetadata(StrictResumeModel):
    filename: Annotated[str, Field(min_length=5, max_length=240)]
    page_count: int = Field(ge=1, le=2)
    template_version: ResumeTemplateVersion = "standard-v2"
    presentation: ResumePresentation | None = None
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
    schema_version: Literal["2"] = "2"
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
