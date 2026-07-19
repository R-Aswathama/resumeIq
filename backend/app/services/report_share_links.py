"""Explicit, revocable, expiring sharing capabilities for owned reports."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import secrets
import uuid

from sqlalchemy.orm import Session

from app.config import settings
from app.models import ReportShareLink
from app.services.auth_sessions import digest_secret


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


@dataclass(frozen=True)
class IssuedShareLink:
    link: ReportShareLink
    token: str


def create_share_link(
    db: Session,
    analysis_id: str,
    *,
    now: datetime | None = None,
    ttl: timedelta | None = None,
) -> IssuedShareLink:
    """Create a link while persisting only its digest."""
    current_time = now or _utcnow()
    link_ttl = ttl or timedelta(hours=settings.report_share_ttl_hours)
    if link_ttl <= timedelta():
        raise ValueError("Share-link TTL must be positive.")

    token = secrets.token_urlsafe(32)
    link = ReportShareLink(
        id=uuid.uuid4().hex,
        analysis_id=analysis_id,
        token_digest=digest_secret(token),
        created_at=current_time,
        expires_at=current_time + link_ttl,
    )
    db.add(link)
    db.flush()
    return IssuedShareLink(link=link, token=token)


def resolve_active_share_link(
    db: Session,
    token: str | None,
    *,
    now: datetime | None = None,
) -> ReportShareLink | None:
    """Resolve only a non-revoked, non-expired opaque sharing capability."""
    if not token:
        return None
    current_time = now or _utcnow()
    return (
        db.query(ReportShareLink)
        .filter(
            ReportShareLink.token_digest == digest_secret(token),
            ReportShareLink.revoked_at.is_(None),
            ReportShareLink.expires_at > current_time,
        )
        .one_or_none()
    )


def revoke_share_link(link: ReportShareLink, *, now: datetime | None = None) -> None:
    """Revoke a link immediately without deleting its minimal audit record."""
    if link.revoked_at is None:
        link.revoked_at = now or _utcnow()