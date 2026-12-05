"""Career Vault and AI Resume Upgrade API endpoints."""
from __future__ import annotations

from hashlib import sha256
import logging
from typing import Awaitable, TypeVar
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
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
    PlatformKey,
    PlatformSyncRequest,
    PlatformSyncResponse,
    SuggestSkillsRequest,
    SuggestSkillsResponse,
    TrimBulletsRequest,
    TrimBulletsResponse,
    VaultAppendRequest,
    VaultAppendResponse,
    VaultDocumentAppendResponse,
    VaultGenerateResumeRequest,
    VaultGenerateResumeResponse,
    VaultImportResponse,
    VaultMetricEnrichRequest,
    VaultMetricEnrichResponse,
    VaultMetricScanRequest,
    VaultMetricScanResponse,
    VaultPolishRequest,
    VaultPolishResponse,
    VaultRecord,
    VaultRecordCreateRequest,
    VaultRecordUpdateRequest,
    VaultUpgradeRequest,
    VaultUpgradeResponse,
)
from app.services.jd_parser import JobDescriptionError, job_description_http_exception
from app.services.platform_sync import PlatformSyncError
from app.services.ratelimit import rate_limit_analyze
from app.services.resume_parser import UnsupportedResumeError
from app.services.vault_service import (
    VaultRevisionConflict,
    append_bullets_to_vault,
    append_vault_document,
    build_career_vault_response,
    create_vault_record,
    delete_vault_record,
    disconnect_vault_platform,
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
    sync_vault_platform,
    update_vault_record,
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
    return build_career_vault_response(vault)


@router.put("", response_model=CareerVaultResponse)
def update_vault(
    payload: CareerVaultUpdateRequest,
    request: Request,
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CareerVaultResponse:
    """Update or initialize the authenticated user's Career Vault."""
    require_csrf(request, auth_context)
    try:
        return save_user_vault(db, auth_context.user.id, payload.raw_content, payload.expected_revision)
    except VaultRevisionConflict as exc:
        raise HTTPException(status_code=409, detail={
            "message": str(exc), "raw_content": exc.raw_content, "revision": exc.revision,
        }) from exc


@router.post("/records", response_model=VaultRecord, status_code=status.HTTP_201_CREATED)
def add_vault_record(
    payload: VaultRecordCreateRequest,
    request: Request,
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> VaultRecord:
    """Add a structured achievement record to the authenticated user's Career Vault."""
    require_csrf(request, auth_context)
    return create_vault_record(db, auth_context.user.id, payload)


@router.patch("/records/{record_id}", response_model=VaultRecord)
def patch_vault_record(
    record_id: str,
    payload: VaultRecordUpdateRequest,
    request: Request,
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> VaultRecord:
    """Update an existing structured Career Vault record."""
    require_csrf(request, auth_context)
    updated = update_vault_record(db, auth_context.user.id, record_id, payload)
    if updated is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Career Vault record not found.")
    return updated


@router.delete("/records/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_vault_record(
    record_id: str,
    request: Request,
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> None:
    """Delete a structured Career Vault record."""
    require_csrf(request, auth_context)
    deleted = delete_vault_record(db, auth_context.user.id, record_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Career Vault record not found.")


@router.post("/platforms/{platform}/sync", response_model=PlatformSyncResponse)
async def sync_platform_profile(
    platform: PlatformKey,
    payload: PlatformSyncRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> PlatformSyncResponse:
    """Sync a public Codeforces, LeetCode, or GeeksforGeeks profile into Career Vault."""
    require_csrf(request, auth_context)
    try:
        return await sync_vault_platform(db, auth_context.user.id, platform, payload)
    except PlatformSyncError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.delete("/platforms/{platform}", response_model=CareerVaultResponse)
def disconnect_platform_profile(
    platform: PlatformKey,
    request: Request,
    handle: str | None = Query(default=None, max_length=80),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CareerVaultResponse:
    """Disconnect a synced coding platform account (or all accounts for that platform) from Career Vault."""
    require_csrf(request, auth_context)
    return disconnect_vault_platform(db, auth_context.user.id, platform, handle=handle)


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
    document, _ = await _read_vault_document(file)
    return document


@router.post("/import-document/append", response_model=VaultDocumentAppendResponse)
async def append_document(
    request: Request,
    file: UploadFile = File(...),
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> VaultDocumentAppendResponse:
    require_csrf(request, auth_context)
    document, raw = await _read_vault_document(file)
    try:
        return append_vault_document(db, auth_context.user.id, document, sha256(raw).hexdigest())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


async def _read_vault_document(file: UploadFile) -> tuple[VaultImportResponse, bytes]:
    raw = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if not raw:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The uploaded document is empty.")
    if len(raw) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Document exceeds the {settings.max_upload_mb} MB limit.",
        )
    try:
        return import_vault_document(filename=file.filename or "document.txt", file_bytes=raw), raw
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






