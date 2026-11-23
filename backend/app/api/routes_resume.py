"""Owner-only structured resume editor endpoints."""
from __future__ import annotations

import json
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
from app.schemas.analysis import AnalysisResult, CoverLetter, OutreachKit, ResumeReview
from app.schemas.resume import (
    RESUME_DISPLAY_NAME_MAX_LENGTH,
    CoverLetterRequest,
    CoverLetterSaveRequest,
    GuestResumeDocument,
    LinkSavedResumeRequest,
    ManualResumeCreateRequest,
    ManualResumeSummary,
    OutreachRequest,
    ResumeContact,
    ResumeDisplayNameResponse,
    ResumeDisplayNameUpdateRequest,
    ResumeDocumentSaveRequest,
    ResumeEditorDocument,
    ResumeJobGuidanceRequest,
    ResumePreviewRequest,
    ResumeRenderRequest,
    ResumeReviewRequest,
    ResumePresentation,
    ResumeTemplateVersion,
    StructuredResume,
    WorkspaceTagsResponse,
    WorkspaceTagsUpdateRequest,
    normalize_workspace_tags,
)
from app.ai import AnalysisInput, ProviderContentFilterError, ProviderRateLimitError, ProviderUnavailableError, get_provider
from app.services.analysis_service import run_analysis, run_cover_letter, run_outreach_kit, run_review
from app.services.jd_parser import JobDescriptionError, get_jd_text, job_description_http_exception
from app.services.renderer_client import (
    RendererClientError,
    compute_cache_key,
    render_resume_pdf,
)
from app.services.ratelimit import rate_limit_analyze, rate_limit_guest_resume_render, rate_limit_resume_render
from app.services.resume_document_service import (
    ResumeDocumentConflictError,
    ResumeDocumentError,
    ResumeProposalDecisionError,
    ResumeSourceRequiredError,
    ValidatedResumeRender,
    editor_document_response,
    new_resume_document_defaults,
    normalize_stored_style_options,
    resume_pdf_filename,
    save_resume_document,
    validate_guest_render_request,
    validate_render_request,
)
from app.services.vault_service import get_user_vault
from app.services.resume_extraction import normalize_structured_resume
from app.services.resume_parser import UnsupportedResumeError, extract_text
from app.services.user_analytics import (
    track_job_guidance,
    track_pdf_generated,
    track_resume_editor_opened,
    track_resume_presentation,
    track_resume_saved,
    track_guest_pdf_generated,
    track_guest_resume_created,
)

router = APIRouter(tags=["resume-editor"])
logger = logging.getLogger("resumeiq.resume-editor")


def require_resume_editor_enabled() -> None:
    if not settings.resume_editor_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")


def require_cover_letter_enabled() -> None:
    if not settings.cover_letter_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")


def _require_resume_template_gallery(
    payload: ResumeDocumentSaveRequest | ResumePreviewRequest | ResumeRenderRequest,
    stored: ResumeDocument | None,
) -> None:
    presentation = payload.presentation
    if (
        presentation is None
        or presentation.template_id == "professional"
        or settings.resume_template_gallery_enabled
        or (stored is not None and stored.template_id == presentation.template_id)
    ):
        return
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")


def _require_resume_style_panel(
    payload: ResumeDocumentSaveRequest | ResumePreviewRequest | ResumeRenderRequest,
    stored: ResumeDocument | None,
) -> None:
    presentation = payload.presentation
    style_panel_available = (
        settings.resume_template_gallery_enabled
        and settings.resume_style_panel_enabled
    )
    if (
        presentation is None
        or presentation.style_options.style_revision is None
        or style_panel_available
    ):
        return
    try:
        stored_styles = (
            ResumePresentation.model_validate(
                {
                    "template_id": stored.template_id,
                    "style_options": normalize_stored_style_options(stored.style_options),
                }
            ).style_options
            if stored else None
        )
    except (TypeError, ValueError):
        stored_styles = None
    # Model validation normalizes omitted defaults and JSON key order before this rollback check.
    if (
        stored is not None
        and stored.template_id == presentation.template_id
        and stored_styles == presentation.style_options
    ):
        return
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")


def _resume_document(db: Session, report_id: str, user_id: str) -> ResumeDocument | None:
    return (
        db.query(ResumeDocument)
        .filter(ResumeDocument.analysis_id == report_id, ResumeDocument.user_id == user_id)
        .one_or_none()
    )


def _standalone_resume_or_404(db: Session, resume_id: str, user_id: str) -> ResumeDocument:
    document = (
        db.query(ResumeDocument)
        .filter(
            ResumeDocument.id == resume_id,
            ResumeDocument.user_id == user_id,
            ResumeDocument.analysis_id.is_(None),
        )
        .one_or_none()
    )
    if document is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    return document


def _any_resume_or_404(db: Session, resume_id: str, user_id: str) -> ResumeDocument:
    """Get any resume (standalone or linked to a report) by ID."""
    document = (
        db.query(ResumeDocument)
        .filter(
            ResumeDocument.id == resume_id,
            ResumeDocument.user_id == user_id,
        )
        .one_or_none()
    )
    if document is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    return document


def _manual_resume_summary(document: ResumeDocument, resume: StructuredResume) -> ManualResumeSummary:
    suffix = "'s resume"
    name_limit = RESUME_DISPLAY_NAME_MAX_LENGTH - len(suffix)
    candidate_name = resume.contact.full_name if (resume.contact and resume.contact.full_name) else "Candidate"
    default_name = f"{candidate_name[:name_limit].rstrip()}{suffix}"
    display_name = document.display_name
    if not display_name and isinstance(document.source_data, dict):
        display_name = document.source_data.get("display_name")
    return ManualResumeSummary(
        id=document.id,
        full_name=candidate_name,
        display_name=display_name or default_name,
        updated_at=document.updated_at,
        tags=normalize_workspace_tags(document.tags if isinstance(document.tags, list) else []),
    )


@router.get("/resumes", response_model=list[ManualResumeSummary])
def list_standalone_resumes(
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> list[ManualResumeSummary]:
    documents = (
        db.query(ResumeDocument)
        .filter(
            ResumeDocument.user_id == context.user.id,
            ResumeDocument.analysis_id.is_(None),
        )
        .order_by(ResumeDocument.updated_at.desc())
        .all()
    )
    summaries: list[ManualResumeSummary] = []
    allowed_fields = set(StructuredResume.model_fields.keys())
    for document in documents:
        raw = document.saved_data or document.source_data
        cleaned = {k: v for k, v in raw.items() if k in allowed_fields} if isinstance(raw, dict) else {}
        try:
            resume = StructuredResume.model_validate(cleaned)
        except (TypeError, ValueError):
            fallback_name = None
            if isinstance(raw, dict):
                contact = raw.get("contact")
                if isinstance(contact, dict) and contact.get("full_name"):
                    fallback_name = contact.get("full_name")
            if not fallback_name and document.display_name:
                fallback_name = document.display_name
            try:
                resume = StructuredResume(contact=ResumeContact(full_name=fallback_name or "Candidate Name"))
            except Exception:
                logger.warning("Skipping invalid standalone resume resume_id=%s", document.id)
                continue
        summaries.append(_manual_resume_summary(document, resume))
    return summaries


@router.post(
    "/resumes",
    response_model=ResumeEditorDocument,
    status_code=status.HTTP_201_CREATED,
)
def create_standalone_resume(
    payload: ManualResumeCreateRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeEditorDocument:
    require_csrf(request, context)
    if payload.document:
        structured_resume = payload.document
        if payload.full_name and not structured_resume.contact.full_name:
            structured_resume.contact.full_name = payload.full_name
    else:
        structured_resume = StructuredResume(
            contact=ResumeContact(full_name=payload.full_name or "Candidate Name")
        )
    defaults = new_resume_document_defaults(structured_resume)
    document = ResumeDocument(
        id=uuid.uuid4().hex,
        analysis_id=None,
        user_id=context.user.id,
        source_data=defaults.document.model_dump(mode="json"),
        proposals=[],
        template_version=defaults.template_version,
        template_id=defaults.presentation.template_id,
        style_options=defaults.presentation.style_options.model_dump(mode="json"),
    )
    db.add(document)
    db.commit()
    db.refresh(document)
    return editor_document_response(None, document)


@router.post(
    "/resumes/import",
    response_model=ResumeEditorDocument,
    status_code=status.HTTP_201_CREATED,
)
async def import_standalone_resume(
    request: Request,
    resume: UploadFile = File(...),
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _rate_limited: None = Depends(rate_limit_analyze),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeEditorDocument:
    require_csrf(request, context)
    structured_resume = await _extract_uploaded_resume(resume)
    defaults = new_resume_document_defaults(structured_resume)
    document = ResumeDocument(
        id=uuid.uuid4().hex,
        analysis_id=None,
        user_id=context.user.id,
        source_data=defaults.document.model_dump(mode="json"),
        proposals=[],
        template_version=defaults.template_version,
        template_id=defaults.presentation.template_id,
        style_options=defaults.presentation.style_options.model_dump(mode="json"),
    )
    db.add(document)
    db.commit()
    db.refresh(document)
    return editor_document_response(None, document)


@router.post(
    "/guest-resumes",
    response_model=GuestResumeDocument,
    status_code=status.HTTP_201_CREATED,
)
def create_guest_resume(
    payload: ManualResumeCreateRequest,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _rate_limited: None = Depends(rate_limit_analyze),
) -> GuestResumeDocument:
    """Create a resume without an account. Nothing is persisted server-side."""
    structured_resume = StructuredResume(contact=ResumeContact(full_name=payload.full_name))
    defaults = new_resume_document_defaults(structured_resume)
    try:
        track_guest_resume_created("scratch")
    except Exception:  # pragma: no cover - non-fatal telemetry
        pass
    return GuestResumeDocument(
        template_version=defaults.template_version,
        document=defaults.document,
        presentation=defaults.presentation,
    )


@router.post(
    "/guest-resumes/import",
    response_model=GuestResumeDocument,
    status_code=status.HTTP_201_CREATED,
)
async def import_guest_resume(
    request: Request,
    resume: UploadFile = File(...),
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    _rate_limited: None = Depends(rate_limit_analyze),
) -> GuestResumeDocument:
    """Import a resume file using AI extraction. Requires sign-in to protect LLM compute."""
    require_csrf(request, context)
    structured_resume = await _extract_uploaded_resume(resume)
    defaults = new_resume_document_defaults(structured_resume)
    try:
        track_guest_resume_created("import")
    except Exception:  # pragma: no cover - non-fatal telemetry
        pass
    return GuestResumeDocument(
        template_version=defaults.template_version,
        document=defaults.document,
        presentation=defaults.presentation,
    )


@router.post("/guest-resumes/preview", response_class=Response)
async def preview_guest_resume_pdf(
    payload: ResumePreviewRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _rate_limited: None = Depends(rate_limit_guest_resume_render),
) -> Response:
    validated = _validated_guest_render_document(payload)
    rendered = await _render_or_http_error(validated, getattr(request.state, "request_id", None), request=request)
    return _preview_pdf_response(rendered, validated, request)


@router.post("/guest-resumes/pdf", response_class=Response)
async def download_guest_resume_pdf(
    payload: ResumeRenderRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _rate_limited: None = Depends(rate_limit_guest_resume_render),
) -> Response:
    validated = _validated_guest_render_document(payload)
    rendered = await _render_or_http_error(validated, getattr(request.state, "request_id", None), request=request)
    filename = resume_pdf_filename(validated.document.contact.full_name)
    ascii_fallback = filename.encode("ascii", "ignore").decode("ascii").strip() or "TryResumeIQ Resume.pdf"
    disposition = (
        f'attachment; filename="{ascii_fallback}"; '
        f"filename*=UTF-8''{quote(filename, safe='')}"
    )
    try:
        track_guest_pdf_generated(rendered.page_count)
    except Exception:  # pragma: no cover - non-fatal telemetry
        pass
    return _pdf_response(
        rendered.content,
        rendered.page_count,
        rendered.warning,
        template_version=rendered.template_version,
        template_id=None,
        disposition=disposition,
        etag=rendered.etag,
    )


@router.get("/resumes/{resume_id}", response_model=ResumeEditorDocument)
def get_standalone_resume(
    resume_id: str,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeEditorDocument:
    document = _any_resume_or_404(db, resume_id, context.user.id)
    try:
        track_resume_editor_opened(context.user.id, resume_id, "standalone")
    except Exception:  # pragma: no cover - non-fatal telemetry
        pass
    return editor_document_response(
        document.analysis_id,
        document,
    )


@router.patch("/resumes/{resume_id}/display-name", response_model=ResumeDisplayNameResponse)
def rename_standalone_resume(
    resume_id: str,
    payload: ResumeDisplayNameUpdateRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeDisplayNameResponse:
    """Rename a workspace entry without changing the resume document itself."""
    require_csrf(request, context)
    document = _any_resume_or_404(db, resume_id, context.user.id)
    document.display_name = payload.display_name
    db.commit()
    db.refresh(document)
    return ResumeDisplayNameResponse(
        id=document.id,
        display_name=document.display_name,
        updated_at=document.updated_at,
    )


@router.patch("/resumes/{resume_id}/tags", response_model=WorkspaceTagsResponse)
def update_resume_tags(
    resume_id: str,
    payload: WorkspaceTagsUpdateRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> WorkspaceTagsResponse:
    """Persist user-defined workspace tags on a resume draft."""
    require_csrf(request, context)
    document = _any_resume_or_404(db, resume_id, context.user.id)
    document.tags = payload.tags
    db.commit()
    db.refresh(document)
    return WorkspaceTagsResponse(
        id=document.id,
        tags=list(document.tags or []),
        updated_at=document.updated_at,
    )


@router.put("/resumes/{resume_id}", response_model=ResumeEditorDocument)
def put_standalone_resume(
    resume_id: str,
    payload: ResumeDocumentSaveRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeEditorDocument:
    require_csrf(request, context)
    stored = _any_resume_or_404(db, resume_id, context.user.id)
    updated = _save_or_http_error(db, stored, payload)
    try:
        track_resume_saved(context.user.id, resume_id, len(payload.decisions))
    except Exception:  # pragma: no cover - non-fatal telemetry
        pass
    _track_presentation_saved(context.user.id, updated.id, payload)
    return editor_document_response(stored.analysis_id, updated)


@router.post(
    "/resumes/{resume_id}/job-guidance",
    response_model=AnalysisResult,
)
async def get_standalone_resume_job_guidance(
    resume_id: str,
    payload: ResumeJobGuidanceRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _rate_limited: None = Depends(rate_limit_analyze),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> AnalysisResult:
    require_csrf(request, context)
    _any_resume_or_404(db, resume_id, context.user.id)
    try:
        job_description = get_jd_text(
            payload.jd_text,
            str(payload.jd_url) if payload.jd_url is not None else None,
        )
        vault_record = get_user_vault(db, context.user.id)
        resolved_vault = (
            vault_record.raw_content.strip()
            if vault_record and vault_record.raw_content and vault_record.raw_content.strip()
            else None
        )
        result, _provider = await run_analysis(
            resume_text=_resume_text_for_analysis(payload.document),
            jd_text=job_description,
            candidate_name=payload.document.contact.full_name,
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
        logger.error("Standalone resume job guidance failed category=%s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not analyze this job right now. Please try again.",
        ) from exc
    
    try:
        job_source = "url" if payload.jd_url is not None else "text"
        track_job_guidance(context.user.id, resume_id, job_source, result.ats_score)
    except Exception:  # pragma: no cover - non-fatal telemetry
        pass
    
    return result


@router.post(
    "/resumes/{resume_id}/review",
    response_model=ResumeReview,
)
async def get_standalone_resume_review(
    resume_id: str,
    payload: ResumeReviewRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _rate_limited: None = Depends(rate_limit_analyze),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeReview:
    require_csrf(request, context)
    _any_resume_or_404(db, resume_id, context.user.id)
    try:
        vault_record = get_user_vault(db, context.user.id)
        resolved_vault = (
            vault_record.raw_content.strip()
            if vault_record and vault_record.raw_content and vault_record.raw_content.strip()
            else None
        )
        result, _provider = await run_review(
            resume_text=_resume_text_for_analysis(payload.document),
            candidate_name=payload.document.contact.full_name,
            vault_text=resolved_vault,
        )
    except ProviderRateLimitError as exc:
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc), headers=headers) from exc
    except ProviderContentFilterError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ProviderUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Standalone resume review failed category=%s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not review this resume right now. Please try again.",
        ) from exc
    return result


@router.post(
    "/resumes/{resume_id}/cover-letter",
    response_model=CoverLetter,
)
async def generate_standalone_resume_cover_letter(
    resume_id: str,
    payload: CoverLetterRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _cover_letter_enabled: None = Depends(require_cover_letter_enabled),
    _rate_limited: None = Depends(rate_limit_analyze),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CoverLetter:
    require_csrf(request, context)
    _any_resume_or_404(db, resume_id, context.user.id)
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
            resume_text=_resume_text_for_analysis(payload.document),
            jd_text=job_description,
            candidate_name=payload.document.contact.full_name,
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
        logger.error("Cover letter generation failed category=%s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not generate a cover letter right now. Please try again.",
        ) from exc
    return result


@router.post(
    "/resumes/{resume_id}/outreach",
    response_model=OutreachKit,
)
async def generate_standalone_resume_outreach_kit(
    resume_id: str,
    payload: OutreachRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _cover_letter_enabled: None = Depends(require_cover_letter_enabled),
    _rate_limited: None = Depends(rate_limit_analyze),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> OutreachKit:
    require_csrf(request, context)
    _any_resume_or_404(db, resume_id, context.user.id)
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
            resume_text=_resume_text_for_analysis(payload.document),
            jd_text=job_description,
            candidate_name=payload.document.contact.full_name,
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
        logger.error("Outreach kit generation failed category=%s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not generate an outreach kit right now. Please try again.",
        ) from exc
    return result


@router.put(
    "/resumes/{resume_id}/cover-letter",
    response_model=CoverLetter,
)
async def save_standalone_resume_cover_letter(
    resume_id: str,
    payload: CoverLetterSaveRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    _cover_letter_enabled: None = Depends(require_cover_letter_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CoverLetter:
    require_csrf(request, context)
    stored = _any_resume_or_404(db, resume_id, context.user.id)
    stored.cover_letter = payload.body.strip() or None
    db.commit()
    return CoverLetter(body=stored.cover_letter or "")


def _resume_text_for_analysis(document: StructuredResume) -> str:
    def compact(value):
        if isinstance(value, dict):
            result = {
                key: compact(item)
                for key, item in value.items()
                if key not in {"id", "schema_version", "section_order", "section_layout"}
            }
            return {key: item for key, item in result.items() if item not in (None, "", [], {})}
        if isinstance(value, list):
            return [compact(item) for item in value]
        return value

    payload = document.model_dump(mode="json")
    visible_layout = [item for item in document.section_layout if item.visible]
    visible_built_ins = {
        item.section_id for item in visible_layout if item.section_type.value != "custom"
    }
    for section in ("summary", "education", "experience", "projects", "achievements", "skills"):
        if section not in visible_built_ins:
            payload[section] = None if section == "summary" else []
    visible_custom_ids = {
        item.section_id for item in visible_layout if item.section_type.value == "custom"
    }
    payload["custom_sections"] = [
        section
        for section in payload["custom_sections"]
        if section["id"] in visible_custom_ids
    ]

    return json.dumps(compact(payload), ensure_ascii=False)


@router.post("/resumes/{resume_id}/preview", response_class=Response)
async def preview_standalone_resume_pdf(
    resume_id: str,
    payload: ResumePreviewRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> Response:
    rate_limit_resume_render(context.user.id)
    validated = _validated_standalone_render_document(
        resume_id, payload, request, context, db
    )
    rendered = await _render_or_http_error(validated, getattr(request.state, "request_id", None), request=request)
    return _preview_pdf_response(rendered, validated, request)


@router.post("/resumes/{resume_id}/pdf", response_class=Response)
async def download_standalone_resume_pdf(
    resume_id: str,
    payload: ResumeRenderRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> Response:
    rate_limit_resume_render(context.user.id)
    validated = _validated_standalone_render_document(
        resume_id, payload, request, context, db
    )
    rendered = await _render_or_http_error(validated, getattr(request.state, "request_id", None), request=request)
    filename = resume_pdf_filename(validated.document.contact.full_name)
    ascii_fallback = filename.encode("ascii", "ignore").decode("ascii").strip() or "TryResumeIQ Resume.pdf"
    disposition = (
        f'attachment; filename="{ascii_fallback}"; '
        f"filename*=UTF-8''{quote(filename, safe='')}"
    )
    try:
        track_pdf_generated(context.user.id, resume_id, rendered.page_count)
    except Exception:  # pragma: no cover - non-fatal telemetry
        pass
    return _pdf_response(
        rendered.content,
        rendered.page_count,
        rendered.warning,
        template_version=rendered.template_version,
        template_id=(rendered.presentation.template_id if rendered.presentation else None),
        disposition=disposition,
        etag=rendered.etag,
    )


@router.get("/reports/{report_id}/resume", response_model=ResumeEditorDocument)
async def get_resume_document(
    report_id: str,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> ResumeEditorDocument:
    report = _owned_report_or_404(db, report_id, context.user.id)
    stored = _resume_document(db, report_id, context.user.id)
    if stored is not None:
        return editor_document_response(report_id, stored)

    if report.resume_text:
        try:
            structured_resume = await _extract_resume_text_source(
                report.resume_text,
                company=report.target_company,
                role=report.target_role,
                candidate_name=report.candidate_name,
            )
            defaults = new_resume_document_defaults(structured_resume)
            document = ResumeDocument(
                id=uuid.uuid4().hex,
                analysis_id=report.id,
                user_id=context.user.id,
                source_data=defaults.document.model_dump(mode="json"),
                proposals=[],
                template_version=defaults.template_version,
                template_id=defaults.presentation.template_id,
                style_options=defaults.presentation.style_options.model_dump(mode="json"),
            )
            db.add(document)
            db.commit()
            db.refresh(document)
            return editor_document_response(report_id, document)
        except Exception as exc:
            logger.warning("On-demand resume extraction failed for report %s: %s", report_id, exc)

    return editor_document_response(report_id, None)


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

    structured_resume = await _extract_uploaded_resume(
        resume,
        company=report.target_company,
        role=report.target_role,
        candidate_name=report.candidate_name,
    )

    defaults = new_resume_document_defaults(structured_resume)
    document = ResumeDocument(
        id=uuid.uuid4().hex,
        analysis_id=report.id,
        user_id=context.user.id,
        source_data=defaults.document.model_dump(mode="json"),
        # The original job description is not retained, so target-specific
        # proposal paths cannot be reconstructed safely for legacy reports.
        proposals=[],
        template_version=defaults.template_version,
        template_id=defaults.presentation.template_id,
        style_options=defaults.presentation.style_options.model_dump(mode="json"),
    )
    db.add(document)
    db.commit()
    db.refresh(document)
    return editor_document_response(report_id, document)


async def _extract_resume_text_source(
    resume_text: str,
    *,
    company: str | None = None,
    role: str | None = None,
    candidate_name: str | None = None,
) -> StructuredResume:
    try:
        source_payload = await get_provider().extract_resume_source(
            AnalysisInput(
                resume_text=resume_text,
                jd_text="",
                company=company,
                role=role,
                candidate_name=candidate_name,
                include_resume_editor=False,
            )
        )
        structured_resume = (
            normalize_structured_resume(source_payload)
            if source_payload is not None
            else None
        )
    except ProviderUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except ProviderRateLimitError as exc:
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc), headers=headers) from exc
    except ProviderContentFilterError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.warning("Resume source extraction failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The resume source could not be processed. Please try again.",
        ) from exc

    if structured_resume is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "source_extraction_failed",
                "message": "We could not read enough content from this resume. Try another file or start from scratch.",
            },
        )
    return structured_resume


async def _extract_uploaded_resume(
    resume: UploadFile,
    *,
    company: str | None = None,
    role: str | None = None,
    candidate_name: str | None = None,
) -> StructuredResume:
    raw = await resume.read(settings.max_upload_mb * 1024 * 1024 + 1)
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

    return await _extract_resume_text_source(
        resume_text,
        company=company,
        role=role,
        candidate_name=candidate_name,
    )



@router.post("/reports/{report_id}/resume/from-saved", response_model=ResumeEditorDocument)
def link_saved_resume_to_report(
    report_id: str,
    payload: LinkSavedResumeRequest,
    request: Request,
    _editor_enabled: None = Depends(require_resume_editor_enabled),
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
                "message": "This report already has a resume source.",
            },
        )
    saved_doc = _any_resume_or_404(db, payload.resume_id, context.user.id)
    document = ResumeDocument(
        id=uuid.uuid4().hex,
        analysis_id=report.id,
        user_id=context.user.id,
        source_data=saved_doc.saved_data or saved_doc.source_data,
        saved_data=saved_doc.saved_data or saved_doc.source_data,
        proposals=[],
        template_version=saved_doc.template_version,
        template_id=saved_doc.template_id,
        style_options=saved_doc.style_options,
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
    updated = _save_or_http_error(db, stored, payload)
    _track_presentation_saved(context.user.id, updated.id, payload)
    return editor_document_response(report_id, updated)


def _track_presentation_saved(
    user_id: str,
    resume_id: str,
    payload: ResumeDocumentSaveRequest,
) -> None:
    presentation = payload.presentation
    if presentation is None:
        return
    styles = presentation.style_options
    customized = styles.style_revision is not None
    try:
        track_resume_presentation(
            user_id,
            resume_id,
            presentation.template_id,
            customized,
            font_family=styles.font_family if customized else None,
            density=styles.density if customized else None,
            margin=styles.margin if customized else None,
            heading_style=styles.heading_style if customized else None,
            accent_color=styles.accent_color if customized else None,
            contact_icons=styles.contact_icons if customized else None,
            header_alignment=getattr(styles, "header_alignment", None) if customized else None,
            font_size=getattr(styles, "font_size", None) if customized else None,
        )
    except Exception:  # pragma: no cover - non-fatal telemetry
        pass


def _save_or_http_error(
    db: Session,
    stored: ResumeDocument | None,
    payload: ResumeDocumentSaveRequest,
) -> ResumeDocument:
    _require_resume_template_gallery(payload, stored)
    _require_resume_style_panel(payload, stored)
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

    return updated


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
    validated = _validated_render_document(report_id, payload, request, context, db)
    rendered = await _render_or_http_error(validated, getattr(request.state, "request_id", None), request=request)
    return _preview_pdf_response(rendered, validated, request)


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
    validated = _validated_render_document(report_id, payload, request, context, db)
    rendered = await _render_or_http_error(validated, getattr(request.state, "request_id", None), request=request)
    filename = resume_pdf_filename(validated.document.contact.full_name)
    ascii_fallback = filename.encode("ascii", "ignore").decode("ascii").strip() or "TryResumeIQ Resume.pdf"
    disposition = (
        f'attachment; filename="{ascii_fallback}"; '
        f"filename*=UTF-8''{quote(filename, safe='')}"
    )
    return _pdf_response(
        rendered.content,
        rendered.page_count,
        rendered.warning,
        template_version=rendered.template_version,
        template_id=(rendered.presentation.template_id if rendered.presentation else None),
        disposition=disposition,
        etag=rendered.etag,
    )


def _validated_render_document(
    report_id: str,
    payload: ResumePreviewRequest | ResumeRenderRequest,
    request: Request,
    context: CurrentAuthContext,
    db: Session,
) -> ValidatedResumeRender:
    require_csrf(request, context)
    _owned_report_or_404(db, report_id, context.user.id)
    stored = _resume_document(db, report_id, context.user.id)
    _require_resume_template_gallery(payload, stored)
    _require_resume_style_panel(payload, stored)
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
    except ResumeDocumentError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc


def _validated_guest_render_document(
    payload: ResumePreviewRequest | ResumeRenderRequest,
) -> ValidatedResumeRender:
    _require_resume_template_gallery(payload, None)
    _require_resume_style_panel(payload, None)
    try:
        return validate_guest_render_request(payload)
    except ResumeProposalDecisionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    except ResumeDocumentError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc


def _validated_standalone_render_document(
    resume_id: str,
    payload: ResumePreviewRequest | ResumeRenderRequest,
    request: Request,
    context: CurrentAuthContext,
    db: Session,
) -> ValidatedResumeRender:
    require_csrf(request, context)
    stored = _standalone_resume_or_404(db, resume_id, context.user.id)
    _require_resume_template_gallery(payload, stored)
    _require_resume_style_panel(payload, stored)
    try:
        return validate_render_request(stored, payload)
    except ResumeProposalDecisionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc
    except ResumeDocumentError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc


async def _render_or_http_error(
    validated: ValidatedResumeRender,
    request_id: str | None,
    request: Request | None = None,
):
    if request is not None and await request.is_disconnected():
        raise HTTPException(
            status_code=499,
            detail={"code": "client_closed", "message": "Client closed request."},
        )
    try:
        return await render_resume_pdf(
            validated.document,
            request_id,
            template_version=validated.template_version,
            presentation=validated.presentation,
        )
    except RendererClientError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc


def _preview_pdf_response(
    rendered: RenderedResumePdf,
    validated: ValidatedResumeRender,
    request: Request,
) -> Response:
    etag = rendered.etag or compute_cache_key(validated.document, validated.template_version, validated.presentation)
    client_etag = request.headers.get("if-none-match")
    if client_etag:
        normalized_client = client_etag.strip()
        weak_etag = f'W/"{etag}"'
        strong_etag = f'"{etag}"'
        if normalized_client in {weak_etag, strong_etag, etag}:
            headers = {
                "Cache-Control": "no-store",
                "ETag": weak_etag,
                "X-Content-Type-Options": "nosniff",
                "X-Resume-Page-Count": str(rendered.page_count),
                "X-Resume-Template-Version": rendered.template_version,
            }
            if rendered.presentation is not None:
                headers["X-Resume-Template-ID"] = rendered.presentation.template_id
            if rendered.warning:
                headers["X-Resume-Warning"] = rendered.warning
            return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=headers)

    return _pdf_response(
        rendered.content,
        rendered.page_count,
        rendered.warning,
        template_version=rendered.template_version,
        template_id=(rendered.presentation.template_id if rendered.presentation else None),
        disposition="inline",
        etag=etag,
    )


def _pdf_response(
    content: bytes,
    page_count: int,
    warning: str | None,
    *,
    template_version: ResumeTemplateVersion,
    template_id: str | None,
    disposition: str,
    etag: str | None = None,
) -> Response:
    headers = {
        "Cache-Control": "no-store",
        "Content-Disposition": disposition,
        "X-Content-Type-Options": "nosniff",
        "X-Resume-Page-Count": str(page_count),
        "X-Resume-Template-Version": template_version,
    }
    if template_id is not None:
        headers["X-Resume-Template-ID"] = template_id
    if warning:
        headers["X-Resume-Warning"] = warning
    if etag:
        headers["ETag"] = f'W/"{etag}"'
    return Response(content=content, media_type="application/pdf", headers=headers)
