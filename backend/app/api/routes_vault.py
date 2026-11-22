"""Career Vault and AI Resume Upgrade API endpoints."""
from __future__ import annotations

import logging
from typing import Awaitable, TypeVar
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session

from app.ai import ProviderContentFilterError, ProviderRateLimitError, ProviderUnavailableError
from app.auth import CurrentAuthContext, require_csrf, require_current_auth_context
from app.config import settings
from app.database import get_db
from app.schemas.vault import (
    CareerVaultResponse,
    CareerVaultUpdateRequest,
    InlineBulletRewriteRequest,
    InlineBulletRewriteResponse,
    InlineSummaryDraftRequest,
    InlineSummaryDraftResponse,
    SuggestSkillsRequest,
    SuggestSkillsResponse,
    TrimBulletsRequest,
    TrimBulletsResponse,
    VaultAppendRequest,
    VaultAppendResponse,
    VaultGenerateResumeRequest,
    VaultGenerateResumeResponse,
    VaultImportResponse,
    VaultMetricEnrichRequest,
    VaultMetricEnrichResponse,
    VaultMetricScanRequest,
    VaultMetricScanResponse,
    VaultPolishRequest,
    VaultPolishResponse,
    VaultUpgradeRequest,
    VaultUpgradeResponse,
)
from app.services.jd_parser import JobDescriptionError, job_description_http_exception
from app.services.ratelimit import rate_limit_analyze
from app.services.resume_parser import UnsupportedResumeError
from app.services.vault_service import (
    append_bullets_to_vault,
    get_user_vault,
    import_vault_document,
    run_inline_bullet_rewrite,
    run_inline_skills_suggest,
    run_inline_summary_draft,
    run_trim_long_bullets,
    run_vault_generate_resume,
    run_vault_metric_enrich,
    run_vault_polish,
    run_vault_upgrade,
    save_user_vault,
    scan_vault_weak_bullets,
)

router = APIRouter(prefix="/vault", tags=["vault"])
logger = logging.getLogger("resumeiq.api.vault")
_T = TypeVar("_T")


async def _run_vault_ai(operation: Awaitable[_T]) -> _T:
    """Propagate AI provider rate limits, safety filters, and unavailability as clean HTTP codes."""
    try:
        return await operation
    except ProviderRateLimitError as exc:
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
            headers=headers,
        ) from exc
    except ProviderContentFilterError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ProviderUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc


@router.get("", response_model=CareerVaultResponse)
def get_vault(
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CareerVaultResponse:
    """Retrieve the authenticated user's Career Vault."""
    vault = get_user_vault(db, auth_context.user.id)
    if vault is None:
        return CareerVaultResponse(raw_content="", updated_at=None)
    return CareerVaultResponse(raw_content=vault.raw_content, updated_at=vault.updated_at)


@router.put("", response_model=CareerVaultResponse)
def update_vault(
    payload: CareerVaultUpdateRequest,
    request: Request,
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CareerVaultResponse:
    """Update or initialize the authenticated user's Career Vault."""
    require_csrf(request, auth_context)
    vault = save_user_vault(db, auth_context.user.id, payload.raw_content)
    return CareerVaultResponse(raw_content=vault.raw_content, updated_at=vault.updated_at)


@router.post("/upgrade-resume", response_model=VaultUpgradeResponse)
async def upgrade_resume(
    payload: VaultUpgradeRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> VaultUpgradeResponse:
    """Cross-reference the active resume draft with the Career Vault to inject quantifiable metrics."""
    require_csrf(request, auth_context)
    return await _run_vault_ai(
        run_vault_upgrade(
            db=db,
            user_id=auth_context.user.id,
            resume=payload.resume,
            target_role=payload.target_role,
            job_description=payload.job_description,
        )
    )


@router.post("/polish", response_model=VaultPolishResponse)
async def polish_vault(
    payload: VaultPolishRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> VaultPolishResponse:
    """Strip code snippets, stack traces, and noise; organize vault notes into clean Markdown."""
    require_csrf(request, auth_context)
    raw_content = payload.raw_content
    if not raw_content.strip():
        vault = get_user_vault(db, auth_context.user.id)
        raw_content = vault.raw_content if vault else ""
    return await _run_vault_ai(run_vault_polish(raw_content=raw_content))


@router.post("/import-document", response_model=VaultImportResponse)
async def import_document(
    request: Request,
    file: UploadFile = File(...),
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
) -> VaultImportResponse:
    """Extract plain text from an uploaded document (PDF, DOCX, TXT, MD) to populate the Career Vault."""
    require_csrf(request, auth_context)
    raw = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if not raw:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The uploaded document is empty.")
    if len(raw) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Document exceeds the {settings.max_upload_mb} MB limit.",
        )
    try:
        return import_vault_document(filename=file.filename or "document.txt", file_bytes=raw)
    except UnsupportedResumeError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/generate-resume", response_model=VaultGenerateResumeResponse)
async def generate_resume_from_vault(
    payload: VaultGenerateResumeRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> VaultGenerateResumeResponse:
    """Generate a complete tailored StructuredResume draft from Career Vault notes and target job info."""
    require_csrf(request, auth_context)
    try:
        return await _run_vault_ai(
            run_vault_generate_resume(
                db=db,
                user_id=auth_context.user.id,
                target_role=payload.target_role,
                job_description=payload.job_description,
                job_url=str(payload.job_url) if payload.job_url else None,
                vault_text=payload.vault_text,
            )
        )
    except JobDescriptionError as exc:
        raise job_description_http_exception(exc) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/rewrite-bullet", response_model=InlineBulletRewriteResponse)
async def rewrite_bullet_inline(
    payload: InlineBulletRewriteRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> InlineBulletRewriteResponse:
    """Rewrite a single resume bullet inline, grounded in the user's Career Vault."""
    require_csrf(request, auth_context)
    try:
        return await _run_vault_ai(
            run_inline_bullet_rewrite(
                db=db,
                user_id=auth_context.user.id,
                bullet_text=payload.bullet_text,
                action=payload.action,
                section=payload.section,
                entry_title=payload.entry_title,
                entry_subtitle=payload.entry_subtitle,
                target_role=payload.target_role,
                job_description=payload.job_description,
            )
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/draft-summary", response_model=InlineSummaryDraftResponse)
async def draft_summary_inline(
    payload: InlineSummaryDraftRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> InlineSummaryDraftResponse:
    """Draft a crisp 2 to 3 line professional summary from the active resume and Career Vault."""
    require_csrf(request, auth_context)
    return await _run_vault_ai(
        run_inline_summary_draft(
            db=db,
            user_id=auth_context.user.id,
            resume=payload.resume,
            target_role=payload.target_role,
            job_description=payload.job_description,
            tone=payload.tone,
        )
    )


@router.post("/trim-bullets", response_model=TrimBulletsResponse)
async def trim_bullets_for_one_page(
    payload: TrimBulletsRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> TrimBulletsResponse:
    """Trim filler wording only from long 3+ line bullets to fit 1 page while keeping every metric."""
    require_csrf(request, auth_context)
    return await _run_vault_ai(
        run_trim_long_bullets(
            db=db,
            user_id=auth_context.user.id,
            resume=payload.resume,
            max_bullets=payload.max_bullets,
            min_chars=payload.min_chars,
            include_llm_when_duplicates=payload.include_llm_when_duplicates,
        )
    )


@router.post("/append", response_model=VaultAppendResponse)
async def append_to_vault(
    payload: VaultAppendRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> VaultAppendResponse:
    """Append newly authored resume bullets to the user's Career Vault without overwriting existing notes."""
    require_csrf(request, auth_context)
    return append_bullets_to_vault(
        db=db,
        user_id=auth_context.user.id,
        items=payload.items,
    )


@router.post("/suggest-skills", response_model=SuggestSkillsResponse)
async def suggest_skills_inline(
    payload: SuggestSkillsRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> SuggestSkillsResponse:
    """Organize existing skills cleanly and surface verified missing skills from Career Vault and resume bullets."""
    require_csrf(request, auth_context)
    return await _run_vault_ai(
        run_inline_skills_suggest(
            db=db,
            user_id=auth_context.user.id,
            resume=payload.resume,
            target_role=payload.target_role,
            job_description=payload.job_description,
        )
    )


@router.post("/metric-scan", response_model=VaultMetricScanResponse)
def scan_vault_metrics(
    payload: VaultMetricScanRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> VaultMetricScanResponse:
    """Scan Career Vault notes for accomplishments lacking quantifiable metrics and return tailored prompt questions."""
    require_csrf(request, auth_context)
    raw_content = payload.raw_content
    if raw_content is None:
        vault = get_user_vault(db, auth_context.user.id)
        raw_content = vault.raw_content if vault else ""
    return scan_vault_weak_bullets(raw_content, max_items=payload.max_items)


@router.post("/metric-enrich", response_model=VaultMetricEnrichResponse)
async def enrich_vault_metric(
    payload: VaultMetricEnrichRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
) -> VaultMetricEnrichResponse:
    """Combine a weak Career Vault bullet with candidate-supplied metric answers into a Google XYZ accomplishment."""
    require_csrf(request, auth_context)
    try:
        return await _run_vault_ai(
            run_vault_metric_enrich(
                user_id=auth_context.user.id,
                original_bullet=payload.original_bullet,
                answers=payload.answers,
                section_title=payload.section_title,
            )
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc






