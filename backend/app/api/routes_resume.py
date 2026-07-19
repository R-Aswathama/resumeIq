"""Owner-only structured resume editor endpoints."""
from __future__ import annotations

import logging
import uuid
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.routes_reports import _owned_report_or_404
from app.auth import CurrentAuthContext, require_csrf, require_current_auth_context
from app.config import settings
from app.database import get_db
from app.models import ResumeDocument
from app.schemas.resume import (
    ResumeDocumentSaveRequest,
    ResumeEditorDocument,
    ResumePreviewRequest,
    ResumeRenderRequest,
)
from app.ai import AnalysisInput, get_provider
from app.services.renderer_client import RendererClientError, render_resume_pdf
from app.services.ratelimit import rate_limit_analyze, rate_limit_resume_render
from app.services.resume_document_service import (
    ResumeDocumentConflictError,
    ResumeDocumentError,
    ResumeProposalDecisionError,
    ResumeSourceRequiredError,
    editor_document_response,
    resume_pdf_filename,
    save_resume_document,
    validate_render_request,
)
from app.services.resume_extraction import normalize_structured_resume
from app.services.resume_parser import UnsupportedResumeError, extract_text

router = APIRouter(tags=["resume-editor"])
logger = logging.getLogger("resumeiq.resume-editor")


def require_resume_editor_enabled() -> None:
    if not settings.resume_editor_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")


def _resume_document(db: Session, report_id: str, user_id: str) -> ResumeDocument | None:
    return (
        db.query(ResumeDocument)
        .filter(ResumeDocument.analysis_id == report_id, ResumeDocument.user_id == user_id)
        .one_or_none()
    )


@router.get("/reports/{report_id}/resume", response_model=ResumeEditorDocument)
def get_resume_document(
    report_id: str,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeEditorDocument:
    _owned_report_or_404(db, report_id, context.user.id)
    return editor_document_response(
        report_id,
        _resume_document(db, report_id, context.user.id),
    )


@router.post("/reports/{report_id}/resume/source", response_model=ResumeEditorDocument)
async def upload_resume_source(
    report_id: str,
    request: Request,
    resume: UploadFile = File(...),
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _rate_limited: None = Depends(rate_limit_analyze),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeEditorDocument:
    require_csrf(request, context)
    report = _owned_report_or_404(db, report_id, context.user.id)
    if _resume_document(db, report_id, context.user.id) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "source_already_exists",
                "message": "This report already has a private resume source.",
            },
        )

    raw = await resume.read()
    if not raw:
        raise HTTPException(status_code=400, detail="The uploaded resume is empty.")
    if len(raw) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Resume exceeds the {settings.max_upload_mb} MB limit.",
        )
    try:
        resume_text = extract_text(resume.filename or "resume", raw)
    except UnsupportedResumeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        provider = get_provider()
        source_payload = await provider.extract_resume_source(
            AnalysisInput(
                resume_text=resume_text,
                jd_text="",
                company=report.target_company,
                role=report.target_role,
                candidate_name=report.candidate_name,
                include_resume_editor=False,
            )
        )
        structured_resume = (
            normalize_structured_resume(source_payload)
            if source_payload is not None
            else None
        )
    except Exception as exc:
        logger.warning("Private source recovery failed report_id=%s", report.id)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The resume source could not be processed. Please try again.",
        ) from exc

    if structured_resume is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "source_extraction_failed",
                "message": "The resume could not be converted into editable sections.",
            },
        )

    document = ResumeDocument(
        id=uuid.uuid4().hex,
        analysis_id=report.id,
        user_id=context.user.id,
        source_data=structured_resume.model_dump(mode="json"),
        # The original job description is not retained, so target-specific
        # proposal paths cannot be reconstructed safely for legacy reports.
        proposals=[],
    )
    db.add(document)
    db.commit()
    db.refresh(document)
    return editor_document_response(report_id, document)


@router.put("/reports/{report_id}/resume", response_model=ResumeEditorDocument)
def put_resume_document(
    report_id: str,
    payload: ResumeDocumentSaveRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeEditorDocument:
    require_csrf(request, context)
    _owned_report_or_404(db, report_id, context.user.id)
    stored = _resume_document(db, report_id, context.user.id)
    try:
        updated = save_resume_document(db, stored, payload)
        db.commit()
    except ResumeDocumentConflictError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    except ResumeSourceRequiredError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    except ResumeProposalDecisionError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    except ResumeDocumentError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc

    return editor_document_response(report_id, updated)


@router.post("/reports/{report_id}/resume/preview", response_class=Response)
async def preview_resume_pdf(
    report_id: str,
    payload: ResumePreviewRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> Response:
    rate_limit_resume_render(context.user.id)
    document = _validated_render_document(report_id, payload, request, context, db)
    rendered = await _render_or_http_error(document, getattr(request.state, "request_id", None))
    return _pdf_response(rendered.content, rendered.page_count, rendered.warning, disposition="inline")


@router.post("/reports/{report_id}/resume/pdf", response_class=Response)
async def download_resume_pdf(
    report_id: str,
    payload: ResumeRenderRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> Response:
    rate_limit_resume_render(context.user.id)
    document = _validated_render_document(report_id, payload, request, context, db)
    rendered = await _render_or_http_error(document, getattr(request.state, "request_id", None))
    filename = resume_pdf_filename(document.contact.full_name)
    ascii_fallback = filename.encode("ascii", "ignore").decode("ascii").strip() or "ResumeIQ Resume.pdf"
    disposition = (
        f'attachment; filename="{ascii_fallback}"; '
        f"filename*=UTF-8''{quote(filename, safe='')}"
    )
    return _pdf_response(rendered.content, rendered.page_count, rendered.warning, disposition=disposition)


def _validated_render_document(
    report_id: str,
    payload: ResumeRenderRequest,
    request: Request,
    context: CurrentAuthContext,
    db: Session,
):
    require_csrf(request, context)
    _owned_report_or_404(db, report_id, context.user.id)
    stored = _resume_document(db, report_id, context.user.id)
    try:
        return validate_render_request(stored, payload)
    except ResumeSourceRequiredError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    except ResumeProposalDecisionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc


async def _render_or_http_error(document, request_id: str | None):
    try:
        return await render_resume_pdf(document, request_id)
    except RendererClientError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc


def _pdf_response(
    content: bytes,
    page_count: int,
    warning: str | None,
    *,
    disposition: str,
) -> Response:
    headers = {
        "Cache-Control": "no-store",
        "Content-Disposition": disposition,
        "X-Content-Type-Options": "nosniff",
        "X-Resume-Page-Count": str(page_count),
    }
    if warning:
        headers["X-Resume-Warning"] = warning
    return Response(content=content, media_type="application/pdf", headers=headers)

