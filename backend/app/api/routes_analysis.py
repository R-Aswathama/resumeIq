"""POST /api/analyze — run a readiness analysis and persist the report."""
from __future__ import annotations

import logging
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.ai import ProviderRateLimitError
from app.config import settings
from app.database import get_db
from app.models import Analysis
from app.schemas import AnalysisResponse
from app.services.analysis_service import run_analysis
from app.services.jd_parser import JobDescriptionError, get_jd_text
from app.services.ratelimit import rate_limit_analyze
from app.services.report_ttl import purge_expired
from app.services.resume_parser import UnsupportedResumeError, extract_text

logger = logging.getLogger("resumeiq.api")

router = APIRouter(tags=["analysis"])


@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_resume(
    resume: UploadFile = File(...),
    jd_text: str | None = Form(default=None),
    jd_url: str | None = Form(default=None),
    company: str | None = Form(default=None),
    role: str | None = Form(default=None),
    candidate_name: str | None = Form(default=None),
    _rate_limited: None = Depends(rate_limit_analyze),
    db: Session = Depends(get_db),
) -> AnalysisResponse:
    raw = await resume.read()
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

    try:
        result, provider = await run_analysis(
            resume_text=resume_text,
            jd_text=jd,
            company=company,
            role=role,
            candidate_name=candidate_name,
        )
    except ProviderRateLimitError as exc:
        headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
        raise HTTPException(status_code=429, detail=str(exc), headers=headers) from exc
    except Exception as exc:
        logger.exception("Analysis failed")
        raise HTTPException(status_code=502, detail=f"Analysis failed: {exc}") from exc

    record = Analysis(
        id=uuid.uuid4().hex,
        candidate_name=result.candidate_name,
        target_company=result.target_company,
        target_role=result.target_role,
        resume_filename=resume.filename,
        overall_match=result.overall_match,
        provider=provider,
        result=result.model_dump(),
    )
    db.add(record)
    db.commit()
    db.refresh(record)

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
    )
