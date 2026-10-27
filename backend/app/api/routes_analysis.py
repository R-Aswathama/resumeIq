"""POST /api/analyze — run a readiness analysis and persist the report."""
from __future__ import annotations

from datetime import datetime, timezone
import logging
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session

from app.auth import CurrentAuthContext, get_current_auth_context, require_csrf
from app.ai import ProviderRateLimitError
from app.config import settings
from app.database import get_db
from app.models import Analysis, ResumeDocument
from app.schemas import AnalysisResponse
from app.services.analysis_service import run_analysis_artifacts
from app.services.jd_parser import JobDescriptionError, get_jd_text
from app.services.ratelimit import rate_limit_analyze
from app.services.report_ttl import purge_expired
from app.services.resume_document_service import new_resume_document_defaults
from app.services.resume_parser import UnsupportedResumeError, extract_text
from app.services.user_analytics import (
    track_report_created,
    track_report_analyzed,
    track_guest_report_analyzed,
    track_suggestion_quality,
)
from app.services.vault_service import get_user_vault

logger = logging.getLogger("resumeiq.api")

router = APIRouter(tags=["analysis"])


@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_resume(
    request: Request,
    resume: UploadFile = File(...),
    jd_text: str | None = Form(default=None),
    jd_url: str | None = Form(default=None),
    company: str | None = Form(default=None),
    role: str | None = Form(default=None),
    candidate_name: str | None = Form(default=None),
    use_vault: bool = Form(default=True),
    vault_text: str | None = Form(default=None),
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext | None = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> AnalysisResponse:
    if auth_context is not None:
        require_csrf(request, auth_context)
    raw = await resume.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if not raw:
        raise HTTPException(status_code=400, detail="The uploaded resume is empty.")
    if len(raw) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"Resume exceeds the {settings.max_upload_mb} MB limit.")

    try:
        resume_text = extract_text(resume.filename or "resume", raw)
    except UnsupportedResumeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        jd = get_jd_text(jd_text, jd_url)
    except JobDescriptionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    resolved_vault = None
    effective_use_vault = use_vault if isinstance(use_vault, bool) else True
    effective_vault_text = vault_text if isinstance(vault_text, str) else None

    if effective_use_vault:
        if effective_vault_text and effective_vault_text.strip():
            resolved_vault = effective_vault_text.strip()
        elif auth_context is not None:
            vault_record = get_user_vault(db, auth_context.user.id)
            if vault_record and vault_record.raw_content and vault_record.raw_content.strip():
                resolved_vault = vault_record.raw_content.strip()

    try:
        artifacts = await run_analysis_artifacts(
            resume_text=resume_text,
            jd_text=jd,
            company=company,
            role=role,
            candidate_name=candidate_name,
            include_resume_editor=False,
            vault_text=resolved_vault,
        )
    except ProviderRateLimitError as exc:
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
        raise HTTPException(status_code=429, detail=str(exc), headers=headers) from exc
    except Exception as exc:
        logger.error("Analysis failed category=%s", type(exc).__name__)
        raise HTTPException(
            status_code=502,
            detail="Could not analyze this resume right now. Please try again.",
        ) from exc

    result = artifacts.result
    provider = artifacts.provider
    try:
        quality = result.suggestion_quality
        track_suggestion_quality(
            evaluator=quality.evaluator,
            evaluated_count=quality.evaluated_count,
            verified_count=quality.verified_count,
            needs_review_count=quality.needs_review_count,
            rejected_count=quality.rejected_count,
            unverified_count=quality.unverified_count,
            latency_ms=quality.evaluation_latency_ms,
        )
    except Exception:  # pragma: no cover - analytics must never change a report
        pass

    # Guests receive a free browser-session-only review. Do not retain the
    # result or create a bearer-style report URL without an account.
    if auth_context is None:
        try:
            track_guest_report_analyzed(provider, result.ats_score)
        except Exception:  # pragma: no cover - non-fatal telemetry
            pass
        structured_resume = getattr(artifacts, "structured_resume", None)
        proposals = getattr(artifacts, "proposals", None)
        return AnalysisResponse(
            created_at=datetime.now(timezone.utc),
            provider=provider,
            result=result,
            persisted=False,
            is_owner=False,
            structured_resume=structured_resume,
            proposals=proposals,
        )

    record = Analysis(
        id=uuid.uuid4().hex,
        candidate_name=result.candidate_name,
        target_company=result.target_company,
        target_role=result.target_role,
        resume_filename=resume.filename,
        resume_text=resume_text,
        overall_match=result.overall_match,
        provider=provider,
        result=result.model_dump(),
        user_id=auth_context.user.id if auth_context else None,
    )
    db.add(record)
    db.flush()
    structured_resume = getattr(artifacts, "structured_resume", None)
    proposals = getattr(artifacts, "proposals", None) or []
    if structured_resume is not None:
        defaults = new_resume_document_defaults(
            structured_resume,
            flexible_enabled=settings.flexible_resume_builder_enabled,
        )
        db.add(
            ResumeDocument(
                id=uuid.uuid4().hex,
                analysis_id=record.id,
                user_id=auth_context.user.id,
                source_data=defaults.document.model_dump(mode="json"),
                proposals=[proposal.model_dump(mode="json") for proposal in proposals],
                template_version=defaults.template_version,
                template_id=(defaults.presentation.template_id if defaults.presentation else None),
                style_options=(
                    defaults.presentation.style_options.model_dump(mode="json")
                    if defaults.presentation
                    else None
                ),
            )
        )
    db.commit()
    db.refresh(record)

    # Track user activity for analytics
    try:
        track_report_created(auth_context.user.id, record.id)
        track_report_analyzed(auth_context.user.id, record.id, provider, result.ats_score, 0)
    except Exception:  # pragma: no cover - non-fatal telemetry
        pass

    # Housekeeping: drop any reports past their TTL (best-effort).
    try:
        purge_expired(db)
    except Exception:  # pragma: no cover - non-fatal
        db.rollback()

    return AnalysisResponse(
        id=record.id,
        created_at=record.created_at,
        provider=provider,
        result=result,
        persisted=True,
        is_owner=auth_context is not None,
        structured_resume=structured_resume,
        proposals=proposals,
    )
