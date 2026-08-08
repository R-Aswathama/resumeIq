"""Strict JSON boundary accepted by the internal resume renderer."""
from __future__ import annotations

from enum import Enum
from typing import Annotated, Literal, TypeAlias

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator


StableId = Annotated[
    str,
    Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$"),
]
ShortText = Annotated[str, Field(min_length=1, max_length=200)]
BodyText = Annotated[str, Field(min_length=1, max_length=2000)]
TemplateVersion: TypeAlias = Literal["standard-v1", "standard-v2"]


class StrictRendererModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ResumeSection(str, Enum):
    SUMMARY = "summary"
    EDUCATION = "education"
    EXPERIENCE = "experience"
    PROJECTS = "projects"
    ACHIEVEMENTS = "achievements"
    SKILLS = "skills"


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
    details: list[ResumeBullet] = Field(default_factory=list, max_length=10)


class ResumeProject(StrictRendererModel):
    id: StableId
    name: ShortText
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


class StructuredResume(StrictRendererModel):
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


class RenderRequest(StrictRendererModel):
    template_version: TemplateVersion = "standard-v1"
    document: StructuredResume
