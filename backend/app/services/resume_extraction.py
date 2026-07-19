"""Validate private model output and assign all persisted resume identifiers."""
from __future__ import annotations

import re

from app.schemas.resume import (
    ExtractedResumeProposal,
    ExtractedStructuredResume,
    PrivateResumeExtraction,
    ProposalOperation,
    ResumeAchievement,
    ResumeBullet,
    ResumeEducation,
    ResumeExperience,
    ResumeLink,
    ResumeProject,
    ResumeProposal,
    ResumeProposalTarget,
    ResumeSection,
    ResumeSkillGroup,
    StructuredResume,
)


def _identifier(prefix: str, index: int) -> str:
    return f"{prefix}-{index + 1}"


def _link_identifier(prefix: str, label: str, index: int) -> str:
    normalized = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-") or "link"
    return f"{prefix}-{normalized}-{index + 1}"[:64]


def _normalize_links(prefix: str, links) -> list[ResumeLink]:
    return [
        ResumeLink(
            id=_link_identifier(prefix, link.label, index),
            label=link.label,
            url=link.url,
        )
        for index, link in enumerate(links)
    ]


def normalize_private_extraction(
    payload: PrivateResumeExtraction | dict,
) -> tuple[StructuredResume, list[ResumeProposal]]:
    """Return a private resume and proposals with server-controlled stable IDs."""
    extracted = (
        payload
        if isinstance(payload, PrivateResumeExtraction)
        else PrivateResumeExtraction.model_validate(payload)
    )
    resume = normalize_structured_resume(extracted.resume)

    proposals: list[ResumeProposal] = []
    for index, proposal in enumerate(extracted.proposals):
        try:
            proposals.append(_normalize_proposal(proposal, index, resume))
        except ValueError:
            # A malformed model suggestion must never invalidate a faithfully
            # extracted source resume. Drop only that proposal, fail closed.
            continue
    return resume, proposals


def normalize_structured_resume(
    payload: ExtractedStructuredResume | dict,
) -> StructuredResume:
    """Assign server-controlled IDs to a source-only structured resume."""
    raw_resume = (
        payload
        if isinstance(payload, ExtractedStructuredResume)
        else ExtractedStructuredResume.model_validate(payload)
    )

    education = [
        ResumeEducation(
            id=_identifier("education", index),
            institution=entry.institution,
            credential=entry.credential,
            location=entry.location,
            start_date=entry.start_date,
            end_date=entry.end_date,
            details=[
                ResumeBullet(id=f"education-{index + 1}-detail-{item_index + 1}", text=text)
                for item_index, text in enumerate(entry.details)
            ],
        )
        for index, entry in enumerate(raw_resume.education)
    ]
    experience = [
        ResumeExperience(
            id=_identifier("experience", index),
            organization=entry.organization,
            title=entry.title,
            location=entry.location,
            start_date=entry.start_date,
            end_date=entry.end_date,
            bullets=[
                ResumeBullet(id=f"experience-{index + 1}-bullet-{item_index + 1}", text=text)
                for item_index, text in enumerate(entry.bullets)
            ],
        )
        for index, entry in enumerate(raw_resume.experience)
    ]
    projects = [
        ResumeProject(
            id=_identifier("project", index),
            name=entry.name,
            summary=entry.summary,
            links=_normalize_links(f"project-{index + 1}", entry.links),
            technologies=entry.technologies,
            bullets=[
                ResumeBullet(id=f"project-{index + 1}-bullet-{item_index + 1}", text=text)
                for item_index, text in enumerate(entry.bullets)
            ],
        )
        for index, entry in enumerate(raw_resume.projects)
    ]
    achievements = [
        ResumeAchievement(id=_identifier("achievement", index), text=entry.text, url=entry.url)
        for index, entry in enumerate(raw_resume.achievements)
    ]
    skills = [
        ResumeSkillGroup(
            id=_identifier("skill-group", index),
            label=entry.label,
            skills=entry.skills,
        )
        for index, entry in enumerate(raw_resume.skills)
    ]

    return StructuredResume(
        schema_version=raw_resume.schema_version,
        contact={
            "full_name": raw_resume.contact.full_name,
            "email": raw_resume.contact.email,
            "phone": raw_resume.contact.phone,
            "location": raw_resume.contact.location,
            "links": _normalize_links("contact", raw_resume.contact.links),
        },
        summary=raw_resume.summary,
        education=education,
        experience=experience,
        projects=projects,
        achievements=achievements,
        skills=skills,
        section_order=raw_resume.section_order,
    )


def _normalize_proposal(
    proposal: ExtractedResumeProposal,
    index: int,
    resume: StructuredResume,
) -> ResumeProposal:
    target = proposal.target
    _validate_target_shape(proposal)
    entry_id: str | None = None
    item_id: str | None = None

    entries = {
        ResumeSection.EDUCATION: resume.education,
        ResumeSection.EXPERIENCE: resume.experience,
        ResumeSection.PROJECTS: resume.projects,
        ResumeSection.ACHIEVEMENTS: resume.achievements,
        ResumeSection.SKILLS: resume.skills,
    }.get(target.section)

    if target.entry_index is not None:
        if entries is None or target.entry_index >= len(entries):
            raise ValueError("proposal entry_index does not identify a source entry")
        entry = entries[target.entry_index]
        entry_id = entry.id

        if target.item_index is not None:
            items = _proposal_items(target.section, entry)
            if target.item_index >= len(items):
                raise ValueError("proposal item_index does not identify a source item")
            item_id = items[target.item_index]
    elif target.item_index is not None:
        raise ValueError("proposal item_index requires entry_index")

    return ResumeProposal(
        id=_identifier("proposal", index),
        target=ResumeProposalTarget(
            section=target.section,
            entry_id=entry_id,
            item_id=item_id,
            field_name=target.field_name,
        ),
        operation=proposal.operation,
        proposed_text=proposal.proposed_text,
        original_text=proposal.original_text,
        reason=proposal.reason,
        grounding=proposal.grounding,
        source_reference=proposal.source_reference,
        job_reference=proposal.job_reference,
    )


def _validate_target_shape(proposal: ExtractedResumeProposal) -> None:
    target = proposal.target
    allowed_fields = {
        ResumeSection.SUMMARY: {"summary"},
        ResumeSection.EDUCATION: {"institution", "credential", "location", "start_date", "end_date", "details", "text"},
        ResumeSection.EXPERIENCE: {"organization", "title", "location", "start_date", "end_date", "bullets", "text"},
        ResumeSection.PROJECTS: {"name", "summary", "technologies", "bullets", "text"},
        ResumeSection.ACHIEVEMENTS: {"text"},
        ResumeSection.SKILLS: {"label", "skills"},
    }
    if target.field_name not in allowed_fields[target.section]:
        raise ValueError("proposal field_name is not editable in this section")

    if target.section == ResumeSection.SUMMARY:
        if target.entry_index is not None or target.item_index is not None:
            raise ValueError("summary proposals cannot target an entry or item")
        return

    if target.section in (ResumeSection.ACHIEVEMENTS, ResumeSection.SKILLS):
        if target.item_index is not None:
            raise ValueError("this proposal section does not support item_index")
        if target.entry_index is None and proposal.operation != ProposalOperation.ADD:
            raise ValueError("only add proposals may omit entry_index in this section")
        return

    if target.entry_index is None:
        raise ValueError("proposal entry_index is required for this section")
    if target.item_index is not None and target.field_name != "text":
        raise ValueError("item proposals must target their text field")
    if target.item_index is None and target.field_name == "text":
        raise ValueError("text proposals require an item_index")


def _proposal_items(section: ResumeSection, entry) -> list[str]:
    if section == ResumeSection.EDUCATION:
        return [item.id for item in entry.details]
    if section in (ResumeSection.EXPERIENCE, ResumeSection.PROJECTS):
        return [item.id for item in entry.bullets]
    if section == ResumeSection.SKILLS:
        return [f"{entry.id}-skill-{index + 1}" for index, _ in enumerate(entry.skills)]
    raise ValueError("this proposal section does not contain targetable items")
