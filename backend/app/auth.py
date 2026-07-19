"""FastAPI dependencies for resolving a user from an opaque session cookie."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import urlsplit

from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import AuthSession, User
from app.services.auth_sessions import IssuedSession, csrf_token_matches, get_active_session, revoke_session


@dataclass(frozen=True)
class CurrentAuthContext:
    """The authenticated user and the active server-side session that proved it."""

    user: User
    session: AuthSession


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _cookie_secure() -> bool:
    return settings.environment.lower() in {"production", "prod"}


def login_transaction_cookie_secure() -> bool:
    """Use the production HTTPS requirement for the OIDC transaction cookie."""
    return _cookie_secure()


def clear_auth_cookies(response: Response) -> None:
    """Clear browser authentication cookies after logout or a failed callback."""
    response.delete_cookie(
        settings.auth_session_cookie_name,
        path="/",
        secure=_cookie_secure(),
        httponly=True,
        samesite="lax",
    )
    response.delete_cookie(
        settings.auth_csrf_cookie_name,
        path="/",
        secure=_cookie_secure(),
        httponly=False,
        samesite="lax",
    )
    response.delete_cookie(
        settings.auth_login_transaction_cookie_name,
        path="/",
        secure=login_transaction_cookie_secure(),
        httponly=True,
        samesite="lax",
    )


def set_auth_session_cookies(response: Response, issued: IssuedSession) -> None:
    """Set the opaque session cookie and JavaScript-readable CSRF companion."""
    max_age = int((issued.expires_at - _utcnow()).total_seconds())
    response.set_cookie(
        settings.auth_session_cookie_name,
        issued.session_token,
        max_age=max(max_age, 1),
        path="/",
        secure=_cookie_secure(),
        httponly=True,
        samesite="lax",
    )
    response.set_cookie(
        settings.auth_csrf_cookie_name,
        issued.csrf_token,
        max_age=max(max_age, 1),
        path="/",
        secure=_cookie_secure(),
        httponly=False,
        samesite="lax",
    )


def get_current_auth_context(
    request: Request,
    db: Session = Depends(get_db),
) -> CurrentAuthContext | None:
    """Resolve a valid cookie session without trusting client-supplied user IDs."""
    session = get_active_session(db, request.cookies.get(settings.auth_session_cookie_name))
    if session is None:
        return None

    user = (
        db.query(User)
        .filter(User.id == session.user_id, User.is_active.is_(True), User.deleted_at.is_(None))
        .one_or_none()
    )
    if user is None:
        revoke_session(session)
        db.commit()
        return None
    return CurrentAuthContext(user=user, session=session)


def require_current_auth_context(
    context: CurrentAuthContext | None = Depends(get_current_auth_context),
) -> CurrentAuthContext:
    """Require a valid session for routes that operate on private user data."""
    if context is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in is required.",
        )
    return context


def require_current_user(
    context: CurrentAuthContext = Depends(require_current_auth_context),
) -> User:
    """Convenience dependency for owner-scoped routes."""
    return context.user


def require_user_when_enforced(
    request: Request,
    context: CurrentAuthContext | None = Depends(get_current_auth_context),
) -> CurrentAuthContext | None:
    """Preserve the temporary disabled/observe rollout while enforcing private mode."""
    if settings.auth_enforcement_required and context is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in is required.",
        )
    if context is not None and request.method not in {"GET", "HEAD", "OPTIONS"}:
        require_csrf(request, context)
    return context


def require_csrf(request: Request, context: CurrentAuthContext) -> None:
    """Require same-origin intent in addition to the browser session cookie."""
    origin = request.headers.get("origin")
    forwarded_proto = request.headers.get("x-forwarded-proto", request.url.scheme).split(",", 1)[0].strip()
    forwarded_host = request.headers.get("x-forwarded-host", request.headers.get("host", request.url.netloc)).split(",", 1)[0].strip()
    request_origin = f"{forwarded_proto}://{forwarded_host}"
    if origin:
        parsed_origin = urlsplit(origin)
        if parsed_origin.scheme and parsed_origin.netloc:
            origin = f"{parsed_origin.scheme}://{parsed_origin.netloc}"
    if origin != request_origin and origin not in settings.auth_trusted_origin_list:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid request origin.")
    if not csrf_token_matches(context.session, request.headers.get("x-csrf-token")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="CSRF validation failed.")