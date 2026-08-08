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
    ResumeDocumentSaveRequest,
    ResumeEditorDocument,
    ResumePreviewRequest,
    ResumeProposal,
    ResumeProposalDecision,
    ResumeRenderRequest,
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


@dataclass(frozen=True)
class ValidatedResumeRender:
    document: StructuredResume
    template_version: ResumeTemplateVersion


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

    source_data = StructuredResume.model_validate(document.source_data)
    saved_data = (
        StructuredResume.model_validate(document.saved_data)
        if document.saved_data is not None
        else source_data
    )
    proposals = [ResumeProposal.model_validate(item) for item in document.proposals]
    decisions = [
        ResumeProposalDecision.model_validate(item)
        for item in (document.saved_decisions or [])
    ]
    return ResumeEditorDocument(
        status="ready",
        resume_id=document.id,
        report_id=report_id,
        template_version=cast(ResumeTemplateVersion, document.template_version),
        version=document.version,
        source_data=source_data,
        document=saved_data,
        proposals=proposals,
        decisions=decisions,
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

    proposals = {
        proposal.id: proposal
        for proposal in (ResumeProposal.model_validate(item) for item in document.proposals)
    }
    decisions = _validate_decisions(proposals, payload.decisions)
    next_version = document.version + 1
    updated = (
        db.query(ResumeDocument)
        .filter(ResumeDocument.id == document.id, ResumeDocument.version == payload.base_version)
        .update(
            {
                ResumeDocument.saved_data: payload.document.model_dump(mode="json"),
                ResumeDocument.saved_decisions: [
                    decision.model_dump(mode="json") for decision in decisions
                ],
                ResumeDocument.version: next_version,
                ResumeDocument.updated_at: datetime.now(timezone.utc),
            },
            synchronize_session=False,
        )
    )
    if updated != 1:
        raise ResumeDocumentConflictError("The resume changed in another session.")

    db.flush()
    refreshed = db.query(ResumeDocument).filter(ResumeDocument.id == document.id).one()
    return refreshed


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
    if document.template_version not in ("standard-v1", "standard-v2"):
        raise ResumeDocumentError("This resume uses an unsupported template version.")
    return ValidatedResumeRender(
        document=payload.document,
        template_version=cast(ResumeTemplateVersion, document.template_version),
    )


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
