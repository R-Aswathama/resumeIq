"""POST /api/analyze — run a readiness analysis and persist the report."""
from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from contextvars import copy_context
from time import perf_counter
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from sqlalchemy.orm import Session

from app.api.resume_access import owned_resume_or_404, require_resume_editor_enabled
from app.auth import CurrentAuthContext, require_csrf, require_current_auth_context
from app.ai import ProviderContentFilterError, ProviderRateLimitError, ProviderUnavailableError
from app.config import settings
from app.database import get_db
from app.models import Analysis, ResumeDocument
from app.schemas import AnalysisResponse
from app.services.analysis_service import run_analysis_artifacts
from app.services.jd_parser import JobDescriptionError, get_jd_text, job_description_http_exception
from app.services.ratelimit import rate_limit_analyze
from app.services.report_ttl import purge_expired
from app.services.resume_document_service import (
    ResumeSourceRequiredError,
    editor_document_response,
    new_resume_document_defaults,
    saved_resume_analysis_text,
)
from app.services.resume_parser import UnsupportedResumeError, extract_text
from app.services.vault_service import compose_vault_context, get_user_vault
from app.services.user_analytics import (
    track_report_created,
    track_report_analyzed,
    track_suggestion_quality,
)

logger = logging.getLogger("resumeiq.api")

router = APIRouter(tags=["analysis"])

# Keep slow input work separate from the workers used by FastAPI sync routes.
_input_workers = ThreadPoolExecutor(max_workers=4, thread_name_prefix="analysis-input")


async def _read_analysis_input(reader: Callable[..., str], *args: object) -> str:
    return await asyncio.get_running_loop().run_in_executor(
        _input_workers, copy_context().run, reader, *args
    )


@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_resume(
    request: Request,
    resume: Annotated[UploadFile | None, File()] = None,
    jd_text: str | None = Form(default=None),
    jd_url: str | None = Form(default=None),
    company: str | None = Form(default=None),
    role: str | None = Form(default=None),
    candidate_name: str | None = Form(default=None),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    _rate_limited: None = Depends(rate_limit_analyze),
    db: Session = Depends(get_db),
    resume_id: Annotated[str | None, Form(max_length=64)] = None,
) -> AnalysisResponse:
    require_csrf(request, auth_context)
    if resume is not None and resume_id is not None:
        raise HTTPException(status_code=422, detail="Choose one resume source.")
    input_started = perf_counter()
    if resume_id is not None:
        require_resume_editor_enabled()
        stored = owned_resume_or_404(db, resume_id, auth_context.user.id)
        draft = editor_document_response(stored.analysis_id, stored)
        if draft.document is None:
            raise HTTPException(status_code=400, detail="This draft has no saved resume content.")
        try:
            resume_text = saved_resume_analysis_text(draft.document)
        except ResumeSourceRequiredError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        resume_filename = draft.display_name or draft.document.contact.full_name or "Saved resume"
    elif resume is not None:
        resume_filename = resume.filename
        raw = await resume.read(settings.max_upload_mb * 1024 * 1024 + 1)
        if not raw:
            raise HTTPException(status_code=400, detail="The uploaded resume is empty.")
        if len(raw) > settings.max_upload_mb * 1024 * 1024:
            raise HTTPException(status_code=413, detail=f"Resume exceeds the {settings.max_upload_mb} MB limit.")

        try:
            resume_text = await _read_analysis_input(extract_text, resume.filename or "resume", raw)
        except UnsupportedResumeError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    else:
        raise HTTPException(status_code=422, detail="Choose a saved resume or upload a file.")

    resume_ready = perf_counter()
    try:
        if jd_url:
            jd = await _read_analysis_input(get_jd_text, jd_text, jd_url)
        else:
            jd = get_jd_text(jd_text, jd_url)
    except JobDescriptionError as exc:
        raise job_description_http_exception(exc) from exc

    logger.info(
        "analysis_inputs_ready resume_ms=%.1f job_description_ms=%.1f",
        (resume_ready - input_started) * 1000,
        (perf_counter() - resume_ready) * 1000,
    )
    try:
        resolved_vault: str | None = None
        vault_record = get_user_vault(db, auth_context.user.id)
        composed_vault = compose_vault_context(vault_record)
        if composed_vault:
            resolved_vault = composed_vault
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
    except ProviderContentFilterError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ProviderUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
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

    record = Analysis(
        id=uuid.uuid4().hex,
        candidate_name=result.candidate_name,
        target_company=result.target_company,
        target_role=result.target_role,
        resume_filename=resume_filename,
        resume_text=resume_text,
        overall_match=result.overall_match,
        provider=provider,
        result=result.model_dump(),
        user_id=auth_context.user.id,
    )
    db.add(record)
    db.flush()
    structured_resume = getattr(artifacts, "structured_resume", None)
    proposals = getattr(artifacts, "proposals", None) or []
    if structured_resume is not None:
        defaults = new_resume_document_defaults(structured_resume)
        db.add(
            ResumeDocument(
                id=uuid.uuid4().hex,
                analysis_id=record.id,
                user_id=auth_context.user.id,
                source_data=defaults.document.model_dump(mode="json"),
                proposals=[proposal.model_dump(mode="json") for proposal in proposals],
                template_version=defaults.template_version,
                template_id=defaults.presentation.template_id,
                style_options=defaults.presentation.style_options.model_dump(mode="json"),
            )
        )
    db.commit()
    db.refresh(record)

    # Track user activity for analytics
    try:
        track_report_created(auth_context.user.id, record.id)
        track_report_analyzed(
            auth_context.user.id, record.id, provider, result.ats_score, (perf_counter() - input_started) * 1000,
        )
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
        is_owner=True,
        structured_resume=structured_resume,
        proposals=proposals,
    )
