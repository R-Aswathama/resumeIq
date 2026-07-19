"""Legacy anonymous-report retention during the authentication transition.

Unowned reports retain the legacy TTL until the private-by-default cutover purges
them. Owned reports are durable and are retained until their owner deletes them.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.config import settings
from app.models import Analysis


def expiry_cutoff() -> datetime:
    """Reports created before this instant are considered expired."""
    return datetime.now(timezone.utc) - timedelta(hours=settings.report_ttl_hours)


def purge_expired(db: Session) -> int:
    """Delete only legacy unowned reports past their temporary TTL."""
    removed = (
        db.query(Analysis)
        .filter(Analysis.user_id.is_(None), Analysis.created_at < expiry_cutoff())
        .delete()
    )
    db.commit()
    return removed
