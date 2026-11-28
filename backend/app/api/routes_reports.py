"""Private report retrieval plus temporary legacy-report compatibility.

Owned reports are always private. Only unowned reports created before the
private-by-default cutover can use the short-lived legacy ID lookup path.
"""
from __future__ import annotations

import logging
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.ai import ProviderContentFilterError, ProviderRateLimitError, ProviderUnavailableError
from app.api.routes_analysis import rate_limit_analyze
from app.auth import CurrentAuthContext, require_csrf, require_current_auth_context, require_user_when_enforced
from app.config import settings
from app.database import get_db
from app.models import Analysis, ReportShareLink, ResumeDocument, SuggestionFeedback
from app.schemas import (
    AnalysisResponse,
    AnalysisResult,
    CoverLetter,
    CreatedReportShareLinkResponse,
    OutreachKit,
    ReportClaimRequest,
    ReportCoverLetterRequest,
    ReportOutreachRequest,
    ReportShareLinkResponse,
    ReportSummary,
    ResumeProposal,
    StructuredResume,
    SuggestionFeedbackCreateRequest,
    SuggestionFeedbackResponse,
    SuggestionQualitySummary,
    WorkspaceTagsResponse,
    WorkspaceTagsUpdateRequest,
)
from app.schemas.resume import normalize_workspace_tags
from app.services.analysis_service import (
    resume_text_for_analysis,
    run_cover_letter,
    run_outreach_kit,
)
from app.services.jd_parser import JobDescriptionError, get_jd_text, job_description_http_exception
from app.services.report_ttl import expiry_cutoff
from app.services.report_share_links import create_share_link, resolve_active_share_link, revoke_share_link
from app.services.resume_document_service import new_resume_document_defaults
from app.services.resume_extraction import normalize_structured_resume
from app.services.vault_service import get_user_vault
from app.services.user_analytics import track_report_review_event, track_suggestion_feedback

logger = logging.getLogger("resumeiq.reports")

router = APIRouter(tags=["reports"])


def require_cover_letter_enabled() -> None:
    if not settings.cover_letter_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")


def _owned_report_or_404(db: Session, report_id: str, user_id: str) -> Analysis:
    row = db.query(Analysis).filter(Analysis.id == report_id).first()
    if row is None:
        raise HTTPException(status_code=404, detail="This report was not found.")
    if row.user_id is None:
        row.user_id = user_id
        db.commit()
    elif row.user_id != user_id:
        raise HTTPException(status_code=404, detail="This report was not found.")
    return row


@router.get("/reports/{report_id}", response_model=AnalysisResponse)
def get_report(
    report_id: str,
    auth_context: CurrentAuthContext | None = Depends(require_user_when_enforced),
    db: Session = Depends(get_db),
) -> AnalysisResponse:
    row = db.query(Analysis).filter(Analysis.id == report_id).one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="This report was not found or the link has expired.")

    if row.user_id is not None:
        # A foreign report intentionally looks identical to an unknown report.
        if auth_context is None or row.user_id != auth_context.user.id:
            raise HTTPException(status_code=404, detail="This report was not found or the link has expired.")
    elif settings.auth_enforcement_required:
        raise HTTPException(status_code=404, detail="This report was not found or the link has expired.")
    else:
        # Compare in SQL so SQLite's timezone-naive datetime round-trip does
        # not change legacy expiry behavior.
        row = (
            db.query(Analysis)
            .filter(
                Analysis.id == report_id,
                Analysis.user_id.is_(None),
                Analysis.created_at >= expiry_cutoff(),
            )
            .one_or_none()
        )
        if row is None:
            raise HTTPException(status_code=404, detail="This report was not found or the link has expired.")
        if auth_context is not None:
            row.user_id = auth_context.user.id
            db.commit()

    is_owner = auth_context is not None and row.user_id == auth_context.user.id
    structured_resume = None
    proposals = None
    if is_owner:
        resume_doc = (
            db.query(ResumeDocument)
            .filter(
                ResumeDocument.analysis_id == row.id,
                ResumeDocument.user_id == auth_context.user.id,
            )
            .one_or_none()
        )
        if resume_doc is not None:
            raw_data = resume_doc.saved_data or resume_doc.source_data
            if raw_data:
                try:
                    structured_resume = StructuredResume.model_validate(raw_data)
                except Exception as exc:
                    logger.warning("Could not validate structured resume for report %s: %s", row.id, exc)
            if resume_doc.proposals:
                try:
                    proposals = [ResumeProposal.model_validate(p) for p in resume_doc.proposals]
                except Exception:
                    logger.warning("Could not validate proposals for report %s", row.id)

    return AnalysisResponse(
        id=row.id,
        created_at=row.created_at,
        provider=row.provider,
        result=AnalysisResult.model_validate(row.result),
        persisted=True,
        is_owner=is_owner,
        structured_resume=structured_resume,
        proposals=proposals,
    )


@router.get("/reports", response_model=list[ReportSummary])
def list_owned_reports(
    auth_context: CurrentAuthContext | None = Depends(require_user_when_enforced),
    db: Session = Depends(get_db),
    limit: int | None = Query(default=None, ge=1, le=100),
) -> list[ReportSummary]:
    # Anonymous callers keep the historical 404 behavior; a signed-in owner can
    # use report history safely during the observe rollout before enforcement.
    if auth_context is None:
        if settings.auth_enforcement_required:
            raise HTTPException(status_code=401, detail="Sign in is required.")
        raise HTTPException(status_code=404, detail="Not found.")

    rows = (
        db.query(
            Analysis.id, Analysis.created_at, Analysis.candidate_name, Analysis.target_company,
            Analysis.target_role, Analysis.overall_match, Analysis.tags,
        )
        .filter(Analysis.user_id == auth_context.user.id)
        .order_by(Analysis.created_at.desc(), Analysis.id.desc())
        .limit(limit)
        .all()
    )
    return [
        ReportSummary(
            id=row.id,
            created_at=row.created_at,
            candidate_name=row.candidate_name,
            target_company=row.target_company,
            target_role=row.target_role,
            overall_match=row.overall_match,
            tags=normalize_workspace_tags(row.tags if isinstance(row.tags, list) else []),
        )
        for row in rows
    ]


@router.patch("/reports/{report_id}/tags", response_model=WorkspaceTagsResponse)
def update_report_tags(
    report_id: str,
    payload: WorkspaceTagsUpdateRequest,
    request: Request,
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> WorkspaceTagsResponse:
    """Persist user-defined workspace tags on an owned readiness report."""
    require_csrf(request, context)
    row = _owned_report_or_404(db, report_id, context.user.id)
    row.tags = payload.tags
    db.commit()
    db.refresh(row)
    return WorkspaceTagsResponse(
        id=row.id,
        tags=list(row.tags or []),
        updated_at=row.created_at,
    )


@router.post("/reports/claim", response_model=AnalysisResponse, status_code=status.HTTP_201_CREATED)
def claim_transient_report(
    claim: ReportClaimRequest,
    request: Request,
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> AnalysisResponse:
    require_csrf(request, context)
    record = Analysis(
        id=uuid.uuid4().hex,
        candidate_name=claim.candidate_name or claim.result.candidate_name,
        target_company=claim.target_company or claim.result.target_company,
        target_role=claim.target_role or claim.result.target_role,
        resume_filename=claim.resume_filename or "resume.pdf",
        overall_match=claim.overall_match if claim.overall_match is not None else claim.result.overall_match,
        provider=claim.provider or "auto",
        result=claim.result.model_dump(),
        user_id=context.user.id,
        resume_text=claim.resume_text,
    )
    db.add(record)
    db.flush()

    if claim.structured_resume is not None and settings.resume_editor_enabled:
        defaults = new_resume_document_defaults(claim.structured_resume)
        db.add(
            ResumeDocument(
                id=uuid.uuid4().hex,
                analysis_id=record.id,
                user_id=context.user.id,
                source_data=defaults.document.model_dump(mode="json"),
                proposals=[proposal.model_dump(mode="json") for proposal in (claim.proposals or [])],
                template_version=defaults.template_version,
                template_id=defaults.presentation.template_id,
                style_options=defaults.presentation.style_options.model_dump(mode="json"),
            )
        )
    db.commit()
    db.refresh(record)
    return AnalysisResponse(
        id=record.id,
        created_at=record.created_at,
        provider=record.provider,
        result=claim.result,
        persisted=True,
        is_owner=True,
        structured_resume=claim.structured_resume,
        proposals=claim.proposals,
    )


def _build_resume_text_from_report(report: Analysis) -> str:
    result = report.result if isinstance(report.result, dict) else {}
    sections: list[str] = []

    name = report.candidate_name or result.get("candidate_name")
    role = report.target_role or result.get("target_role")
    company = report.target_company or result.get("target_company")

    header: list[str] = []
    if name:
        header.append(f"Candidate: {name}")
    if role:
        header.append(f"Target Role: {role}")
    if company:
        header.append(f"Target Company: {company}")
    if header:
        sections.append("\n".join(header))

    strengths = result.get("strengths") or []
    if strengths:
        sections.append("Key Strengths & Qualifications:\n" + "\n".join(f"- {s}" for s in strengths))

    bullets = result.get("bullet_improvements") or []
    if bullets:
        bullet_lines: list[str] = []
        for b in bullets:
            if isinstance(b, dict):
                text = b.get("improved") or b.get("original")
            else:
                text = str(b)
            if text:
                bullet_lines.append(f"- {text}")
        if bullet_lines:
            sections.append("Professional Experience & Achievements:\n" + "\n".join(bullet_lines))

    additions = result.get("resume_additions") or []
    if additions:
        sections.append("Relevant Experience & Highlights:\n" + "\n".join(f"- {a}" for a in additions))

    skills: list[str] = []
    for item in result.get("roadmap") or []:
        if isinstance(item, dict) and item.get("skill"):
            skills.append(item["skill"])
    for s in result.get("missing_skills") or []:
        if isinstance(s, str) and s:
            skills.append(s)
    if skills:
        sections.append("Skills & Technologies:\n" + ", ".join(skills))

    return "\n\n".join(sections) if sections else "Candidate Experience and Skills"


@router.post(
    "/reports/{report_id}/cover-letter",
    response_model=CoverLetter,
)
async def generate_report_cover_letter(
    report_id: str,
    payload: ReportCoverLetterRequest,
    request: Request,
    _cover_letter_enabled: None = Depends(require_cover_letter_enabled),
    _rate_limited: None = Depends(rate_limit_analyze),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CoverLetter:
    require_csrf(request, context)
    report = _owned_report_or_404(db, report_id, context.user.id)
    resume_doc = (
        db.query(ResumeDocument)
        .filter(ResumeDocument.analysis_id == report_id, ResumeDocument.user_id == context.user.id)
        .first()
    )

    if payload.document is not None:
        resume_text = resume_text_for_analysis(payload.document)
        candidate_name = payload.document.contact.full_name
    elif resume_doc is not None and (resume_doc.saved_data or resume_doc.source_data):
        structured = StructuredResume.model_validate(resume_doc.saved_data or resume_doc.source_data)
        resume_text = resume_text_for_analysis(structured)
        candidate_name = structured.contact.full_name
    else:
        resume_text = _build_resume_text_from_report(report)
        candidate_name = report.candidate_name or (
            report.result.get("candidate_name") if isinstance(report.result, dict) else None
        )

    try:
        job_description = get_jd_text(
            payload.jd_text,
            str(payload.jd_url) if payload.jd_url is not None else None,
        )
        use_vault = getattr(payload, "use_vault", True)
        vault_text = getattr(payload, "vault_text", None)
        resolved_vault = None
        if use_vault:
            if vault_text is not None and vault_text.strip():
                resolved_vault = vault_text.strip()
            else:
                vault_record = get_user_vault(db, context.user.id)
                if vault_record and vault_record.raw_content and vault_record.raw_content.strip():
                    resolved_vault = vault_record.raw_content.strip()

        result, _provider = await run_cover_letter(
            resume_text=resume_text,
            jd_text=job_description,
            company=report.target_company
            or (report.result.get("target_company") if isinstance(report.result, dict) else None),
            role=report.target_role
            or (report.result.get("target_role") if isinstance(report.result, dict) else None),
            candidate_name=candidate_name,
            tone=payload.tone,
            length=payload.length,
            vault_text=resolved_vault,
        )
    except JobDescriptionError as exc:
        raise job_description_http_exception(exc) from exc
    except ProviderRateLimitError as exc:
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc), headers=headers) from exc
    except ProviderContentFilterError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ProviderUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Report cover letter generation failed category=%s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not generate a cover letter right now. Please try again.",
        ) from exc

    if resume_doc is not None:
        resume_doc.cover_letter = result.body
        db.commit()

    return result


@router.post(
    "/reports/{report_id}/outreach",
    response_model=OutreachKit,
)
async def generate_report_outreach_kit(
    report_id: str,
    payload: ReportOutreachRequest,
    request: Request,
    _cover_letter_enabled: None = Depends(require_cover_letter_enabled),
    _rate_limited: None = Depends(rate_limit_analyze),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> OutreachKit:
    require_csrf(request, context)
    report = _owned_report_or_404(db, report_id, context.user.id)
    resume_doc = (
        db.query(ResumeDocument)
        .filter(ResumeDocument.analysis_id == report_id, ResumeDocument.user_id == context.user.id)
        .first()
    )

    if payload.document is not None:
        resume_text = resume_text_for_analysis(payload.document)
        candidate_name = payload.document.contact.full_name
    elif resume_doc is not None and (resume_doc.saved_data or resume_doc.source_data):
        structured = StructuredResume.model_validate(resume_doc.saved_data or resume_doc.source_data)
        resume_text = resume_text_for_analysis(structured)
        candidate_name = structured.contact.full_name
    else:
        resume_text = _build_resume_text_from_report(report)
        candidate_name = report.candidate_name or (
            report.result.get("candidate_name") if isinstance(report.result, dict) else None
        )

    try:
        job_description = get_jd_text(
            payload.jd_text,
            str(payload.jd_url) if payload.jd_url is not None else None,
        )
        use_vault = getattr(payload, "use_vault", True)
        vault_text = getattr(payload, "vault_text", None)
        resolved_vault = None
        if use_vault:
            if vault_text is not None and vault_text.strip():
                resolved_vault = vault_text.strip()
            else:
                vault_record = get_user_vault(db, context.user.id)
                if vault_record and vault_record.raw_content and vault_record.raw_content.strip():
                    resolved_vault = vault_record.raw_content.strip()

        result, _provider = await run_outreach_kit(
            resume_text=resume_text,
            jd_text=job_description,
            company=report.target_company
            or (report.result.get("target_company") if isinstance(report.result, dict) else None),
            role=report.target_role
            or (report.result.get("target_role") if isinstance(report.result, dict) else None),
            candidate_name=candidate_name,
            recipient_role=payload.recipient_role,
            vault_text=resolved_vault,
        )
    except JobDescriptionError as exc:
        raise job_description_http_exception(exc) from exc
    except ProviderRateLimitError as exc:
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc), headers=headers) from exc
    except ProviderContentFilterError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ProviderUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Report outreach kit generation failed category=%s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not generate an outreach kit right now. Please try again.",
        ) from exc

    return result


@router.post("/reports/{report_id}/share-links", response_model=CreatedReportShareLinkResponse, status_code=status.HTTP_201_CREATED)
def create_report_share_link(
    report_id: str,
    request: Request,
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CreatedReportShareLinkResponse:
    require_csrf(request, context)
    report = _owned_report_or_404(db, report_id, context.user.id)
    issued = create_share_link(db, report.id)
    db.commit()
    db.refresh(issued.link)
    return CreatedReportShareLinkResponse(
        id=issued.link.id,
        token=issued.token,
        created_at=issued.link.created_at,
        expires_at=issued.link.expires_at,
        revoked_at=issued.link.revoked_at,
    )


@router.get("/reports/{report_id}/share-links", response_model=list[ReportShareLinkResponse])
def list_report_share_links(
    report_id: str,
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> list[ReportShareLinkResponse]:
    _owned_report_or_404(db, report_id, context.user.id)
    rows = (
        db.query(ReportShareLink)
        .filter(ReportShareLink.analysis_id == report_id)
        .order_by(ReportShareLink.created_at.desc())
        .all()
    )
    return [
        ReportShareLinkResponse(
            id=row.id,
            created_at=row.created_at,
            expires_at=row.expires_at,
            revoked_at=row.revoked_at,
        )
        for row in rows
    ]


@router.post("/reports/{report_id}/review-events", status_code=status.HTTP_204_NO_CONTENT)
def report_review_event(
    report_id: str,
    event: Annotated[Literal["first_review", "accepted_edit", "pdf_export", "docx_export"], Body(embed=True)],
    request: Request,
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> Response:
    require_csrf(request, context)
    owner = db.query(Analysis.id).filter(Analysis.id == report_id, Analysis.user_id == context.user.id).first()
    if owner is None:
        raise HTTPException(status_code=404, detail="This report was not found.")
    track_report_review_event(report_id, event)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/reports/{report_id}/suggestion-feedback",
    response_model=SuggestionFeedbackResponse,
    status_code=status.HTTP_201_CREATED,
)
def submit_suggestion_feedback(
    report_id: str,
    payload: SuggestionFeedbackCreateRequest,
    request: Request,
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> SuggestionFeedbackResponse:
    """Store a user signal, never the edited resume text itself."""
    require_csrf(request, context)
    report = _owned_report_or_404(db, report_id, context.user.id)
    result = AnalysisResult.model_validate(report.result)
    known_ids = {item.suggestion.id for item in result.evaluated_suggestions}
    if payload.suggestion_id not in known_ids:
        raise HTTPException(status_code=404, detail="This evaluated suggestion was not found.")

    feedback = SuggestionFeedback(
        id=uuid.uuid4().hex,
        analysis_id=report.id,
        user_id=context.user.id,
        suggestion_id=payload.suggestion_id,
        action=payload.action,
        edited_text_length=len(payload.edited_text.strip()) if payload.edited_text else None,
    )
    db.add(feedback)
    db.commit()
    db.refresh(feedback)
    try:
        track_suggestion_feedback(payload.action)
    except Exception:  # pragma: no cover - product feedback must not fail the action
        pass
    return SuggestionFeedbackResponse(id=feedback.id, created_at=feedback.created_at)


@router.delete("/reports/{report_id}/share-links/{share_link_id}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
def delete_report_share_link(
    report_id: str,
    share_link_id: str,
    request: Request,
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> Response:
    require_csrf(request, context)
    _owned_report_or_404(db, report_id, context.user.id)
    link = (
        db.query(ReportShareLink)
        .filter(ReportShareLink.id == share_link_id, ReportShareLink.analysis_id == report_id)
        .one_or_none()
    )
    if link is None:
        raise HTTPException(status_code=404, detail="This share link was not found.")
    revoke_share_link(link)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _sanitize_for_shared_showcase(raw_result: dict | AnalysisResult) -> AnalysisResult:
    """Sanitize report data for external sharing into a candidate showcase.

    External reviewers, hiring managers, and recruiters should see the candidate's
    scorecard, demonstrated strengths, and role alignment, while internal coaching
    advice (bullet rewrites, missing gaps, resume additions, and interview prep) is excluded.
    """
    if isinstance(raw_result, AnalysisResult):
        data = raw_result.model_dump()
    elif isinstance(raw_result, dict):
        data = dict(raw_result)
    else:
        data = {}

    data["bullet_improvements"] = []
    data["resume_additions"] = []
    data["vault_remediations"] = []
    data["potential_score"] = None
    data["application_readiness"] = None
    data["placement_suggestions"] = []
    data["missing_skills"] = []
    data["missing_projects"] = []
    data["roadmap"] = []
    data["interview_questions"] = []
    data["interview_prep"] = None
    data["evaluated_suggestions"] = []
    data["suggestion_quality"] = SuggestionQualitySummary().model_dump()

    return AnalysisResult.model_validate(data)


@router.get(
    "/showcase/{share_token}",
    response_model=AnalysisResponse,
    response_model_exclude={"proposals", "structured_resume"},
)
@router.get(
    "/share/{share_token}",
    response_model=AnalysisResponse,
    response_model_exclude={"proposals", "structured_resume"},
)
def get_shared_report(share_token: str, db: Session = Depends(get_db)) -> AnalysisResponse:
    link = resolve_active_share_link(db, share_token)
    if link is None:
        raise HTTPException(status_code=404, detail="This shared report was not found.")
    row = db.query(Analysis).filter(Analysis.id == link.analysis_id).one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="This shared report was not found.")
    return AnalysisResponse(
        id=row.id,
        created_at=row.created_at,
        provider=row.provider,
        result=_sanitize_for_shared_showcase(row.result),
        persisted=True,
        is_owner=False,
    )

