"""Strict JSON boundary accepted by the internal resume renderer."""
from __future__ import annotations

from enum import Enum
from typing import Annotated, Literal, TypeAlias

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator, model_serializer, model_validator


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
TemplateVersion: TypeAlias = Literal[
    "standard-v1",
    "standard-v2",
    "compact-v1",
    "student-v1",
    "professional-style-v1",
    "compact-style-v1",
    "student-style-v1",
    "professional-style-v2",
    "compact-style-v2",
    "student-style-v2",
]
TemplateId: TypeAlias = Literal["professional", "compact", "student"]
StyleRevision: TypeAlias = Literal["style-v1"]
AccentColor: TypeAlias = Literal["black", "navy", "teal", "slate", "forest"]
HeaderAlignment: TypeAlias = Literal["center", "left"]
FontSize: TypeAlias = Literal["small", "medium", "large"]


class StrictRendererModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ResumeStyleOptions(StrictRendererModel):
    style_revision: StyleRevision | None = None
    font_family: Literal["lato", "source-sans", "libertinus"] = "lato"
    density: Literal["compact", "balanced", "spacious"] = "balanced"
    margin: Literal["narrow", "standard"] = "standard"
    heading_style: Literal["ruled", "clean"] = "ruled"
    accent_color: AccentColor = "black"
    contact_icons: bool = True

    @model_serializer(mode="wrap")
    def serialize_active_revision(self, handler):
        data = handler(self)
        if self.style_revision is None:
            data.pop("style_revision", None)
        return data


class ResumeStyleOverrides(StrictRendererModel):
    """Omitted or null values inherit from the selected layout."""

    style_revision: Literal["style-v2"]
    font_family: Literal["lato", "source-sans", "libertinus"] | None = None
    density: Literal["compact", "balanced", "spacious"] | None = None
    margin: Literal["narrow", "standard"] | None = None
    heading_style: Literal["ruled", "clean"] | None = None
    accent_color: AccentColor | None = None
    contact_icons: bool | None = None
    header_alignment: HeaderAlignment | None = None
    font_size: FontSize | None = None

    @model_serializer(mode="wrap")
    def serialize_overrides(self, handler):
        return {key: value for key, value in handler(self).items() if value is not None}


class ResumePresentation(StrictRendererModel):
    template_id: TemplateId
    style_options: ResumeStyleOptions | ResumeStyleOverrides = Field(default_factory=ResumeStyleOptions)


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


class ResumeLink(StrictRendererModel):
    id: StableId
    label: ShortText
    url: HttpUrl


class ResumeContact(StrictRendererModel):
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


class ResumeBullet(StrictRendererModel):
    id: StableId
    text: BodyText


class ResumeExperience(StrictRendererModel):
    id: StableId
    organization: ShortText | None = None
    title: ShortText
    title_bold: bool = False
    location: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    start_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    end_date: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    bullets: list[ResumeBullet] = Field(default_factory=list, max_length=20)


class ResumeEducation(StrictRendererModel):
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


class ResumeProject(StrictRendererModel):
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


class ResumeAchievement(StrictRendererModel):
    id: StableId
    text: BodyText
    url: HttpUrl | None = None


class ResumeSkillGroup(StrictRendererModel):
    id: StableId
    label: ShortText
    skills: list[Annotated[str, Field(min_length=1, max_length=80)]] = Field(
        default_factory=list,
        max_length=50,
    )


class ResumeCustomEntry(StrictRendererModel):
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


class ResumeCustomSection(StrictRendererModel):
    id: CustomSectionId
    entries: list[ResumeCustomEntry] = Field(default_factory=list, max_length=20)


class ResumeSectionLayout(StrictRendererModel):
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


class StructuredResume(StrictRendererModel):
    schema_version: Literal["1", "2"] = "1"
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
    def validate_versioned_layout(self) -> "StructuredResume":
        if self.schema_version == "1":
            if self.custom_sections or self.section_layout:
                raise ValueError("schema version 1 does not support flexible sections")
            return self

        if not self.section_layout:
            raise ValueError("schema version 2 requires section_layout")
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


class RenderRequest(StrictRendererModel):
    template_version: TemplateVersion = "standard-v1"
    presentation: ResumePresentation | None = None
    document: StructuredResume

    @model_validator(mode="after")
    def validate_supported_presentation(self) -> "RenderRequest":
        if self.document.schema_version == "2" and self.presentation is None:
            raise ValueError("flexible resume documents require a presentation")
        if self.document.schema_version == "1" and self.presentation is not None:
            raise ValueError("resume presentation requires schema version 2")
        if self.presentation is None:
            if self.template_version not in ("standard-v1", "standard-v2"):
                raise ValueError("unsupported resume presentation")
            return self
        default_styles = ResumePresentation(template_id="professional").style_options
        styles = self.presentation.style_options
        if styles.style_revision is None:
            expected_version = {
                "professional": "standard-v2",
                "compact": "compact-v1",
                "student": "student-v1",
            }[self.presentation.template_id]
            supported = styles == default_styles
        elif styles.style_revision == "style-v1":
            expected_version = {
                "professional": "professional-style-v1",
                "compact": "compact-style-v1",
                "student": "student-style-v1",
            }[self.presentation.template_id]
            supported = True
        else:
            expected_version = {
                "professional": "professional-style-v2",
                "compact": "compact-style-v2",
                "student": "student-style-v2",
            }[self.presentation.template_id]
            supported = True
        if not supported or self.template_version != expected_version:
            raise ValueError("unsupported resume presentation")
        return self
