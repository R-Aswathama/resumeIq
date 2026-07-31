"""Transactional deletion of a user's ResumeIQ-owned data."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.models import Analysis, AuthSession, FeedbackSubmission, ReportShareLink, ResumeDocument, User


def delete_user_account(db: Session, user: User) -> None:
    """Delete only data owned by one user, including active share capabilities."""
    analysis_ids = [
        analysis_id
        for (analysis_id,) in db.query(Analysis.id).filter(Analysis.user_id == user.id).all()
    ]
    if analysis_ids:
        db.query(ReportShareLink).filter(ReportShareLink.analysis_id.in_(analysis_ids)).delete(
            synchronize_session=False
        )
        db.query(ResumeDocument).filter(ResumeDocument.analysis_id.in_(analysis_ids)).delete(
            synchronize_session=False
        )
        db.query(Analysis).filter(Analysis.id.in_(analysis_ids)).delete(synchronize_session=False)
    db.query(FeedbackSubmission).filter(FeedbackSubmission.user_id == user.id).delete(synchronize_session=False)
    db.query(AuthSession).filter(AuthSession.user_id == user.id).delete(synchronize_session=False)
    db.delete(user)