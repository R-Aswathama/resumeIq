"""Job parsing and ingestion API endpoints."""
from __future__ import annotations

import logging
from fastapi import APIRouter, Depends, HTTPException, status

from app.schemas.jobs import JobUrlParseRequest, ParsedJobResponse
from app.services.jd_parser import (
    JobDescriptionError,
    job_description_http_exception,
    parse_job_url,
)
from app.services.ratelimit import rate_limit_analyze

router = APIRouter(prefix="/jobs", tags=["jobs"])
logger = logging.getLogger("resumeiq.api.jobs")


@router.post("/parse-url", response_model=ParsedJobResponse)
def parse_job_link(
    payload: JobUrlParseRequest,
    _rate_limited: None = Depends(rate_limit_analyze),
) -> ParsedJobResponse:
    """Fetch and parse job details (title, company, description) safely from a public URL."""
    try:
        parsed = parse_job_url(str(payload.url))
        return ParsedJobResponse(
            title=parsed.title,
            company=parsed.company,
            description=parsed.description,
            source_url=str(payload.url),
        )
    except JobDescriptionError as exc:
        raise job_description_http_exception(exc) from exc
    except Exception as exc:  # pragma: no cover - safety fallback
        logger.exception("Unexpected error while parsing job URL: %s", payload.url)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not extract job description from the provided URL.",
        ) from exc
