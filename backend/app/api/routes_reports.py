"""Private report retrieval plus temporary legacy-report compatibility.

Owned reports are always private. Only unowned reports created before the
private-by-default cutover can use the short-lived legacy ID lookup path.
"""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.auth import CurrentAuthContext, require_csrf, require_current_auth_context, require_user_when_enforced
from app.config import settings
from app.database import get_db
from app.models import Analysis, ReportShareLink, SuggestionFeedback
from app.schemas import (
    AnalysisResponse,
    AnalysisResult,
    CreatedReportShareLinkResponse,
    ReportClaimRequest,
    ReportShareLinkResponse,
    ReportSummary,
    SuggestionFeedbackCreateRequest,
    SuggestionFeedbackResponse,
)
from app.services.report_ttl import expiry_cutoff
from app.services.report_share_links import create_share_link, resolve_active_share_link, revoke_share_link
from app.services.user_analytics import track_suggestion_feedback

router = APIRouter(tags=["reports"])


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

    return AnalysisResponse(
        id=row.id,
        created_at=row.created_at,
        provider=row.provider,
        result=AnalysisResult.model_validate(row.result),
        persisted=True,
        is_owner=auth_context is not None and row.user_id == auth_context.user.id,
    )


@router.get("/reports", response_model=list[ReportSummary])
def list_owned_reports(
    auth_context: CurrentAuthContext | None = Depends(require_user_when_enforced),
    db: Session = Depends(get_db),
) -> list[ReportSummary]:
    # Anonymous callers keep the historical 404 behavior; a signed-in owner can
    # use report history safely during the observe rollout before enforcement.
    if auth_context is None:
        if settings.auth_enforcement_required:
            raise HTTPException(status_code=401, detail="Sign in is required.")
        raise HTTPException(status_code=404, detail="Not found.")

    rows = (
        db.query(Analysis)
        .filter(Analysis.user_id == auth_context.user.id)
        .order_by(Analysis.created_at.desc())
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
        )
        for row in rows
    ]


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
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return AnalysisResponse(
        id=record.id,
        created_at=record.created_at,
        provider=record.provider,
        result=claim.result,
        persisted=True,
        is_owner=True,
    )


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


@router.get("/share/{share_token}", response_model=AnalysisResponse)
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
        result=AnalysisResult.model_validate(row.result),
        persisted=True,
        is_owner=False,
    )
