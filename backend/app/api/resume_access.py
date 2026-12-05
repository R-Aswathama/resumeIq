"""Shared access checks for saved resume documents."""
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.models import ResumeDocument


def require_resume_editor_enabled() -> None:
    if not settings.resume_editor_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")


def owned_resume_or_404(db: Session, resume_id: str, user_id: str) -> ResumeDocument:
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
