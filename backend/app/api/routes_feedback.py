"""Public product-feedback submission endpoint."""
from __future__ import annotations

import logging
import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.auth import CurrentAuthContext, get_current_auth_context, require_csrf
from app.database import get_db
from app.models import FeedbackSubmission
from app.schemas import FeedbackCreateRequest, FeedbackSubmissionResponse
from app.services.ratelimit import rate_limit_feedback

router = APIRouter(prefix="/feedback", tags=["feedback"])
logger = logging.getLogger("resumeiq.api")


@router.post("", response_model=FeedbackSubmissionResponse, status_code=status.HTTP_201_CREATED)
def submit_feedback(
    payload: FeedbackCreateRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_feedback),
    auth_context: CurrentAuthContext | None = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> FeedbackSubmissionResponse:
    if auth_context is not None:
        require_csrf(request, auth_context)

    submission = FeedbackSubmission(
        id=uuid.uuid4().hex,
        user_id=auth_context.user.id if auth_context else None,
        category=payload.category,
        message=payload.message,
        contact_email=payload.contact_email,
        page_path=payload.page_path,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    logger.info(
        "Feedback received: id=%s category=%s authenticated=%s has_page_context=%s",
        submission.id,
        submission.category,
        submission.user_id is not None,
        submission.page_path is not None,
    )
    return FeedbackSubmissionResponse(id=submission.id, created_at=submission.created_at)