"""Owner-only resume document loading and explicit optimistic saves."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import re
from typing import cast

from sqlalchemy.orm import Session

from app.models import ResumeDocument
from app.schemas.resume import (
    ProposalDecisionState,
    ProposalGrounding,
    ResumeContact,
    ResumeDocumentSaveRequest,
    ResumeEditorDocument,
    ResumeFlexibleUpgradeRequest,
    ResumePreviewRequest,
    ResumePresentation,
    ResumeProposal,
    ResumeProposalDecision,
    ResumeRenderRequest,
    ResumeSection,
    ResumeSectionLayout,
    ResumeSectionType,
    ResumeTemplateVersion,
    StructuredResume,
)


class ResumeDocumentError(ValueError):
    code = "invalid_resume_document"


class ResumeSourceRequiredError(ResumeDocumentError):
    code = "source_required"


class ResumeDocumentConflictError(ResumeDocumentError):
    code = "stale_resume_version"


class ResumeProposalDecisionError(ResumeDocumentError):
    code = "invalid_proposal_decision"


class ResumePresentationError(ResumeDocumentError):
    code = "unsupported_resume_presentation"


@dataclass(frozen=True)
class ValidatedResumeRender:
    document: StructuredResume
    template_version: ResumeTemplateVersion
    presentation: ResumePresentation | None


@dataclass(frozen=True)
class NewResumeDocumentDefaults:
    document: StructuredResume
    template_version: ResumeTemplateVersion
    presentation: ResumePresentation | None


_SECTION_TITLES = {
    ResumeSection.SUMMARY: "Summary",
    ResumeSection.EDUCATION: "Education",
    ResumeSection.EXPERIENCE: "Experience",
    ResumeSection.PROJECTS: "Projects",
    ResumeSection.ACHIEVEMENTS: "Achievements",
    ResumeSection.SKILLS: "Skills",
}


def new_resume_document_defaults(
    document: StructuredResume,
    *,
    flexible_enabled: bool,
) -> NewResumeDocumentDefaults:
    if not flexible_enabled:
        return NewResumeDocumentDefaults(
            document=document,
            template_version="standard-v2",
            presentation=None,
        )
    presentation = ResumePresentation(template_id="professional")
    return NewResumeDocumentDefaults(
        document=_upgrade_document_to_v2(document),
        template_version=_resolve_presentation(presentation),
        presentation=presentation,
    )


def _clean_resume_dict(raw: dict | None) -> dict:
    if not isinstance(raw, dict):
        return {}
    allowed_fields = set(StructuredResume.model_fields.keys())
    return {k: v for k, v in raw.items() if k in allowed_fields}


def _safe_validate_resume(raw: dict | None, fallback_name: str | None = None) -> StructuredResume:
    cleaned = _clean_resume_dict(raw)
    try:
        return StructuredResume.model_validate(cleaned)
    except Exception:
        name = fallback_name
        if isinstance(raw, dict):
            contact = raw.get("contact")
            if isinstance(contact, dict) and contact.get("full_name"):
                name = contact.get("full_name")
        return StructuredResume(contact=ResumeContact(full_name=name or "Candidate Name"))


def editor_document_response(
    report_id: str | None,
    document: ResumeDocument | None,
) -> ResumeEditorDocument:
    if document is None:
        return ResumeEditorDocument(
            status="source_required",
            report_id=report_id,
            version=1,
        )

    fallback_name = None
    if isinstance(document.source_data, dict):
        contact_dict = document.source_data.get("contact")
        if isinstance(contact_dict, dict):
            fallback_name = contact_dict.get("full_name")

    source_data = _safe_validate_resume(document.source_data, fallback_name=fallback_name)
    saved_data = (
        _safe_validate_resume(document.saved_data, fallback_name=source_data.contact.full_name)
        if document.saved_data is not None
        else source_data
    )
    proposals = [ResumeProposal.model_validate(item) for item in document.proposals]
    decisions = [
        ResumeProposalDecision.model_validate(item)
        for item in (document.saved_decisions or [])
    ]
    presentation = _stored_presentation(document)
    display_name = document.display_name
    if not display_name and isinstance(document.source_data, dict):
        display_name = document.source_data.get("display_name")
    return ResumeEditorDocument(
        status="ready",
        resume_id=document.id,
        report_id=report_id,
        template_version=cast(ResumeTemplateVersion, document.template_version),
        presentation=presentation,
        version=document.version,
        source_data=source_data,
        document=saved_data,
        proposals=proposals,
        decisions=decisions,
        cover_letter=document.cover_letter,
        display_name=display_name,
    )


def save_resume_document(
    db: Session,
    document: ResumeDocument | None,
    payload: ResumeDocumentSaveRequest,
) -> ResumeDocument:
    if document is None:
        raise ResumeSourceRequiredError("Upload the source resume before saving edits.")
    if payload.base_version != document.version:
        raise ResumeDocumentConflictError("The resume changed in another session.")
    _validate_saved_flexible_document(payload.document)

    proposals = {
        proposal.id: proposal
        for proposal in (ResumeProposal.model_validate(item) for item in document.proposals)
    }
    decisions = _validate_decisions(proposals, payload.decisions)
    presentation = payload.presentation or _stored_presentation(document)
    if payload.document.schema_version == "2" and presentation is None:
        raise ResumePresentationError(
            "Flexible resume documents require an explicit supported presentation."
        )
    resolved_template_version = (
        _resolve_presentation(presentation)
        if presentation is not None
        else document.template_version
    )
    next_version = document.version + 1
    update_values = {
        ResumeDocument.saved_data: payload.document.model_dump(mode="json"),
        ResumeDocument.saved_decisions: [
            decision.model_dump(mode="json") for decision in decisions
        ],
        ResumeDocument.version: next_version,
        ResumeDocument.updated_at: datetime.now(timezone.utc),
    }
    if payload.presentation is not None:
        explicit_presentation = payload.presentation
        update_values.update(
            {
                ResumeDocument.template_id: explicit_presentation.template_id,
                ResumeDocument.style_options: explicit_presentation.style_options.model_dump(mode="json"),
                ResumeDocument.template_version: resolved_template_version,
            }
        )
    updated = (
        db.query(ResumeDocument)
        .filter(ResumeDocument.id == document.id, ResumeDocument.version == payload.base_version)
        .update(
            update_values,
            synchronize_session=False,
        )
    )
    if updated != 1:
        raise ResumeDocumentConflictError("The resume changed in another session.")

    db.flush()
    refreshed = db.query(ResumeDocument).filter(ResumeDocument.id == document.id).one()
    return refreshed


def _validate_saved_flexible_document(document: StructuredResume) -> None:
    if document.schema_version != "2":
        return
    custom_titles = {
        item.section_id: item.title
        for item in document.section_layout
        if item.section_type == ResumeSectionType.CUSTOM
    }
    for section in document.custom_sections:
        if not section.entries:
            name = custom_titles.get(section.id, "").strip() or "the custom section"
            raise ResumeDocumentError(
                f"Add an entry to {name}, or remove it."
            )


def upgrade_resume_document(
    db: Session,
    document: ResumeDocument,
    payload: ResumeFlexibleUpgradeRequest,
) -> ResumeDocument:
    if payload.base_version != document.version:
        raise ResumeDocumentConflictError("The resume changed in another session.")

    current = StructuredResume.model_validate(document.saved_data or document.source_data)
    if current.schema_version == "2":
        if _stored_presentation(document) is None:
            raise ResumePresentationError("This flexible resume has no presentation metadata.")
        return document

    flexible = _upgrade_document_to_v2(current)
    presentation = ResumePresentation(template_id="professional")
    template_version = _resolve_presentation(presentation)
    next_version = document.version + 1
    updated = (
        db.query(ResumeDocument)
        .filter(
            ResumeDocument.id == document.id,
            ResumeDocument.version == payload.base_version,
        )
        .update(
            {
                ResumeDocument.saved_data: flexible.model_dump(mode="json"),
                ResumeDocument.template_id: presentation.template_id,
                ResumeDocument.style_options: presentation.style_options.model_dump(mode="json"),
                ResumeDocument.template_version: template_version,
                ResumeDocument.version: next_version,
                ResumeDocument.updated_at: datetime.now(timezone.utc),
            },
            synchronize_session=False,
        )
    )
    if updated != 1:
        raise ResumeDocumentConflictError("The resume changed in another session.")

    db.flush()
    return db.query(ResumeDocument).filter(ResumeDocument.id == document.id).one()


def _upgrade_document_to_v2(document: StructuredResume) -> StructuredResume:
    ordered_sections = list(document.section_order)
    ordered_sections.extend(
        section for section in ResumeSection if section not in ordered_sections
    )
    payload = document.model_dump(mode="json")
    payload.update(
        {
            "schema_version": "2",
            "custom_sections": [],
            "section_layout": [
                ResumeSectionLayout(
                    section_id=section.value,
                    section_type=ResumeSectionType(section.value),
                    title=_SECTION_TITLES[section],
                ).model_dump(mode="json")
                for section in ordered_sections
            ],
        }
    )
    return StructuredResume.model_validate(payload)


def validate_guest_render_request(
    payload: ResumePreviewRequest | ResumeRenderRequest,
) -> ValidatedResumeRender:
    """Validate a render request for an unauthenticated caller.

    Guest resumes are never persisted, so this skips every DB-backed lookup
    that ``validate_render_request`` needs for an owned resume.
    """
    if payload.decisions:
        raise ResumeProposalDecisionError("Guest resumes do not support tailoring proposals.")
    presentation = payload.presentation
    if payload.document.schema_version == "2" and presentation is None:
        raise ResumePresentationError(
            "Flexible resume documents require an explicit supported presentation."
        )
    template_version = _resolve_presentation(presentation) if presentation is not None else "standard-v2"
    return ValidatedResumeRender(
        document=payload.document,
        template_version=template_version,
        presentation=presentation,
    )


def validate_render_request(
    document: ResumeDocument | None,
    payload: ResumePreviewRequest | ResumeRenderRequest,
) -> ValidatedResumeRender:
    if document is None:
        raise ResumeSourceRequiredError("Upload the source resume before generating a PDF.")
    proposals = {
        proposal.id: proposal
        for proposal in (ResumeProposal.model_validate(item) for item in document.proposals)
    }
    _validate_decisions(proposals, payload.decisions)
    presentation = payload.presentation or _stored_presentation(document)
    if payload.document.schema_version == "2" and presentation is None:
        raise ResumePresentationError(
            "Flexible resume documents require an explicit supported presentation."
        )
    if presentation is not None:
        template_version = _resolve_presentation(presentation)
    else:
        if document.template_version not in ("standard-v1", "standard-v2"):
            raise ResumeDocumentError("This resume uses an unsupported template version.")
        template_version = cast(ResumeTemplateVersion, document.template_version)
    return ValidatedResumeRender(
        document=payload.document,
        template_version=template_version,
        presentation=presentation,
    )


def _stored_presentation(document: ResumeDocument) -> ResumePresentation | None:
    if document.template_id is None:
        if document.style_options is not None:
            raise ResumePresentationError("This resume has invalid presentation metadata.")
        return None
    try:
        return ResumePresentation.model_validate(
            {
                "template_id": document.template_id,
                "style_options": document.style_options or {},
            }
        )
    except (TypeError, ValueError) as exc:
        raise ResumePresentationError("This resume has invalid presentation metadata.") from exc


def _resolve_presentation(presentation: ResumePresentation) -> ResumeTemplateVersion:
    default_styles = ResumePresentation(template_id="professional").style_options
    styles = presentation.style_options
    if styles.style_revision is None:
        if styles != default_styles:
            raise ResumePresentationError("This template or style combination is not available yet.")
        if presentation.template_id == "professional":
            return "standard-v2"
        if presentation.template_id == "compact":
            return "compact-v1"
        return "student-v1"
    if styles.style_revision == "style-v2":
        if presentation.template_id == "professional":
            return "professional-style-v2"
        if presentation.template_id == "compact":
            return "compact-style-v2"
        return "student-style-v2"
    if presentation.template_id == "professional":
        return "professional-style-v1"
    if presentation.template_id == "compact":
        return "compact-style-v1"
    return "student-style-v1"


def resume_pdf_filename(full_name: str) -> str:
    cleaned = re.sub(r"[\x00-\x1f\x7f<>:\"/\\|?*]", "", full_name)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")
    if not cleaned:
        cleaned = "TryResumeIQ Resume"
    return f"{cleaned[:200].rstrip(' .')}.pdf"


def _validate_decisions(
    proposals: dict[str, ResumeProposal],
    decisions: list[ResumeProposalDecision],
) -> list[ResumeProposalDecision]:
    seen: set[str] = set()
    for decision in decisions:
        if decision.proposal_id in seen:
            raise ResumeProposalDecisionError("A proposal decision was submitted more than once.")
        seen.add(decision.proposal_id)

        proposal = proposals.get(decision.proposal_id)
        if proposal is None:
            raise ResumeProposalDecisionError("A proposal decision does not belong to this resume.")
        if (
            proposal.grounding == ProposalGrounding.REQUIRES_EVIDENCE
            and decision.state in (ProposalDecisionState.APPLIED, ProposalDecisionState.EDITED)
            and decision.evidence_note is None
        ):
            raise ResumeProposalDecisionError(
                "Applied confirmation-required proposals need a private evidence note."
            )
    return decisions
