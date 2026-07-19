"""Hosted-identity mapping and opaque server-side session primitives.

The browser receives only random session and CSRF values. PostgreSQL stores
their SHA-256 digests so a database disclosure cannot replay a session cookie.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import hmac
import secrets
import uuid

from sqlalchemy.orm import Session

from app.config import settings
from app.models import AuthSession, User


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_id() -> str:
    return uuid.uuid4().hex


def _new_secret() -> str:
    return secrets.token_urlsafe(32)


def digest_secret(value: str) -> str:
    """Return a stable digest suitable for indexed secret lookup."""
    if not value:
        raise ValueError("Secret values must not be empty.")
    return sha256(value.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class HostedIdentity:
    """Claims verified by the hosted OIDC provider, before local user mapping."""

    issuer: str
    subject: str
    email: str | None = None
    display_name: str | None = None

    def __post_init__(self) -> None:
        if not self.issuer.strip() or not self.subject.strip():
            raise ValueError("Hosted identity issuer and subject are required.")


@dataclass(frozen=True)
class IssuedSession:
    """Raw values returned once to the response-cookie layer."""

    session_token: str
    csrf_token: str
    expires_at: datetime


def get_or_create_user(
    db: Session,
    identity: HostedIdentity,
    *,
    now: datetime | None = None,
) -> User:
    """Map a verified external `(issuer, subject)` to a stable internal user."""
    current_time = now or _utcnow()
    user = (
        db.query(User)
        .filter(User.issuer == identity.issuer, User.subject == identity.subject)
        .one_or_none()
    )
    if user is None:
        user = User(
            id=_new_id(),
            issuer=identity.issuer,
            subject=identity.subject,
            email=identity.email,
            display_name=identity.display_name,
            created_at=current_time,
            updated_at=current_time,
        )
        db.add(user)
        db.flush()
        return user

    user.email = identity.email
    user.display_name = identity.display_name
    user.updated_at = current_time
    return user


def issue_session(
    db: Session,
    user_id: str,
    *,
    now: datetime | None = None,
    ttl: timedelta | None = None,
) -> IssuedSession:
    """Persist digests and return one-time raw values for secure cookies."""
    current_time = now or _utcnow()
    session_ttl = ttl or timedelta(hours=settings.auth_session_ttl_hours)
    if session_ttl <= timedelta():
        raise ValueError("Session TTL must be positive.")

    session_token = _new_secret()
    csrf_token = _new_secret()
    expires_at = current_time + session_ttl
    db.add(
        AuthSession(
            id=_new_id(),
            user_id=user_id,
            token_digest=digest_secret(session_token),
            csrf_token_digest=digest_secret(csrf_token),
            issued_at=current_time,
            last_used_at=current_time,
            expires_at=expires_at,
        )
    )
    db.flush()
    return IssuedSession(session_token=session_token, csrf_token=csrf_token, expires_at=expires_at)


def get_active_session(db: Session, session_token: str | None, *, now: datetime | None = None) -> AuthSession | None:
    """Find a non-revoked, non-expired session by its opaque browser value."""
    if not session_token:
        return None
    current_time = now or _utcnow()
    return (
        db.query(AuthSession)
        .filter(
            AuthSession.token_digest == digest_secret(session_token),
            AuthSession.revoked_at.is_(None),
            AuthSession.expires_at > current_time,
        )
        .one_or_none()
    )


def csrf_token_matches(session: AuthSession, csrf_token: str | None) -> bool:
    """Constant-time comparison of a presented CSRF token against its digest."""
    if not csrf_token:
        return False
    return hmac.compare_digest(session.csrf_token_digest, digest_secret(csrf_token))


def revoke_session(session: AuthSession, *, now: datetime | None = None) -> None:
    """Invalidate a session immediately while retaining a minimal audit record."""
    if session.revoked_at is None:
        session.revoked_at = now or _utcnow()


def purge_expired_sessions(db: Session, *, now: datetime | None = None) -> int:
    """Remove expired session digests after they can no longer be replayed."""
    current_time = now or _utcnow()
    removed = db.query(AuthSession).filter(AuthSession.expires_at <= current_time).delete()
    db.flush()
    return removed