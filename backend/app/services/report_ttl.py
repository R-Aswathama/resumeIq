"""Shareable-report retention: reports expire after a TTL and are purged.

Correctness (a link 404s once expired) comes from filtering on read; ``purge_expired``
is best-effort housekeeping so the table doesn't grow unbounded.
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
    """Delete reports past their TTL. Returns how many were removed."""
    removed = db.query(Analysis).filter(Analysis.created_at < expiry_cutoff()).delete()
    db.commit()
    return removed
