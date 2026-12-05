"""Microsoft Entra External ID authorization-code flow support.

The service is deliberately isolated from HTTP routes so OAuth state, PKCE, and
claim handling can be tested with a fake provider. Provider tokens are never
persisted; ResumeIQ keeps only its own opaque browser session.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hmac
import json
import secrets
from typing import Any, Protocol
from urllib.parse import urlsplit, urlunsplit
import uuid

from cryptography.fernet import Fernet, InvalidToken
from msal import ConfidentialClientApplication
from sqlalchemy.orm import Session

from app.config import settings
from app.models import AuthLoginTransaction, User
from app.services.auth_sessions import HostedIdentity, IssuedSession, digest_secret, get_or_create_user, issue_session


class OidcConfigurationError(RuntimeError):
    """Raised when hosted identity is intentionally not configured yet."""


class OidcAuthenticationError(RuntimeError):
    """Raised for an invalid, expired, replayed, or rejected login callback."""


class OidcClient(Protocol):
    def initiate_auth_code_flow(self, scopes: list[str], **kwargs: Any) -> dict[str, Any]: ...

    def acquire_token_by_auth_code_flow(
        self,
        auth_code_flow: dict[str, Any],
        auth_response: dict[str, str],
        scopes: list[str] | None = None,
        **kwargs: Any,
    ) -> dict[str, Any]: ...


@dataclass(frozen=True)
class OidcLoginStart:
    transaction_id: str
    authorization_url: str
    expires_at: datetime


@dataclass(frozen=True)
class OidcLoginCompletion:
    user: User
    session: IssuedSession
    return_path: str


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(value: datetime) -> datetime:
    """Normalize SQLite's naive datetime round-trip to the UTC contract."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _new_id() -> str:
    return uuid.uuid4().hex


def _new_state() -> str:
    return secrets.token_urlsafe(32)


def _safe_return_path(value: str | None) -> str:
    if not value:
        return "/"
    parsed = urlsplit(value)
    if parsed.scheme or parsed.netloc or not parsed.path.startswith("/") or parsed.path.startswith("//") or "\\" in parsed.path:
        return "/"
    return urlunsplit(("", "", parsed.path, parsed.query, parsed.fragment))


def _require_config() -> None:
    if not settings.auth_provider_configured:
        raise OidcConfigurationError("Hosted sign-in is not configured.")


def _secret_value(secret: object | None) -> str:
    if secret is None:
        raise OidcConfigurationError("Hosted sign-in is not configured.")
    getter = getattr(secret, "get_secret_value", None)
    return getter() if callable(getter) else str(secret)


def _cipher() -> Fernet:
    _require_config()
    try:
        return Fernet(_secret_value(settings.auth_transaction_encryption_key).encode("utf-8"))
    except ValueError as exc:
        raise OidcConfigurationError("Authentication transaction encryption is misconfigured.") from exc


def get_oidc_client() -> OidcClient:
    _require_config()
    return ConfidentialClientApplication(
        settings.auth_client_id,
        authority=settings.auth_authority,
        client_credential=_secret_value(settings.auth_client_secret),
    )


def begin_login(
    db: Session,
    *,
    return_path: str | None,
    browser_binding: str | None = None,
    now: datetime | None = None,
    client: OidcClient | None = None,
) -> OidcLoginStart:
    """Create a single-use encrypted MSAL flow and return its redirect URL."""
    _require_config()
    current_time = now or _utcnow()
    state = _new_state()
    oidc_client = client or get_oidc_client()
    flow = oidc_client.initiate_auth_code_flow(
        settings.auth_scope_list,
        redirect_uri=settings.auth_redirect_uri,
        state=state,
        # Entra redirects with a top-level GET, which carries the short-lived
        # SameSite=Lax transaction cookie back to ResumeIQ. The callback
        # exchanges the code immediately and redirects to a clean local URL.
        response_mode="query",
    )
    authorization_url = flow.get("auth_uri")
    if not isinstance(authorization_url, str) or not authorization_url:
        raise OidcConfigurationError("Hosted sign-in did not produce an authorization URL.")

    expires_at = current_time + timedelta(minutes=settings.auth_login_transaction_ttl_minutes)
    transaction = AuthLoginTransaction(
        id=_new_id(),
        state_digest=digest_secret(state),
        browser_binding_digest=digest_secret(browser_binding) if browser_binding else None,
        flow_ciphertext=_cipher().encrypt(json.dumps(flow).encode("utf-8")).decode("utf-8"),
        return_path=_safe_return_path(return_path),
        created_at=current_time,
        expires_at=expires_at,
    )
    db.add(transaction)
    db.flush()
    return OidcLoginStart(
        transaction_id=transaction.id,
        authorization_url=authorization_url,
        expires_at=expires_at,
    )


def complete_login(
    db: Session,
    *,
    transaction_id: str | None,
    auth_response: dict[str, str],
    browser_binding: str | None = None,
    now: datetime | None = None,
    client: OidcClient | None = None,
) -> OidcLoginCompletion:
    """Consume a valid callback and create a ResumeIQ user session."""
    _require_config()
    current_time = now or _utcnow()
    state = auth_response.get("state")
    if not state:
        raise OidcAuthenticationError("Sign-in state validation failed.")

    if transaction_id:
        transaction = db.query(AuthLoginTransaction).filter(AuthLoginTransaction.id == transaction_id).one_or_none()
    elif browser_binding:
        transaction = (
            db.query(AuthLoginTransaction)
            .filter(AuthLoginTransaction.state_digest == digest_secret(state))
            .one_or_none()
        )
    else:
        raise OidcAuthenticationError("Sign-in transaction is missing.")

    if (
        transaction is None
        or transaction.consumed_at is not None
        or _as_utc(transaction.expires_at) <= current_time
    ):
        raise OidcAuthenticationError("Sign-in transaction is invalid or expired.")

    if not hmac.compare_digest(transaction.state_digest, digest_secret(state)):
        raise OidcAuthenticationError("Sign-in state validation failed.")
    if browser_binding and (
        transaction.browser_binding_digest is None
        or not hmac.compare_digest(transaction.browser_binding_digest, digest_secret(browser_binding))
    ):
        raise OidcAuthenticationError("Sign-in browser binding validation failed.")

    try:
        flow = json.loads(_cipher().decrypt(transaction.flow_ciphertext.encode("utf-8")))
    except (InvalidToken, ValueError, json.JSONDecodeError) as exc:
        raise OidcAuthenticationError("Sign-in transaction could not be restored.") from exc

    result = (client or get_oidc_client()).acquire_token_by_auth_code_flow(
        flow,
        auth_response,
        scopes=settings.auth_scope_list,
    )
    claims = result.get("id_token_claims")
    if not isinstance(claims, dict):
        raise OidcAuthenticationError(_token_exchange_error_message(result))

    _validate_claims(claims, current_time)
    transaction.consumed_at = current_time
    user = get_or_create_user(
        db,
        HostedIdentity(
            issuer=str(claims["iss"]),
            subject=str(claims["sub"]),
            email=_claim_text(claims, "email", "preferred_username"),
            display_name=_claim_text(claims, "name"),
        ),
        now=current_time,
    )
    if not user.is_active or user.deleted_at is not None:
        raise OidcAuthenticationError("This account is unavailable.")
    session = issue_session(db, user.id, now=current_time)
    return OidcLoginCompletion(user=user, session=session, return_path=transaction.return_path)


def _claim_text(claims: dict[str, Any], *names: str) -> str | None:
    for name in names:
        value = claims.get(name)
        if isinstance(value, str) and value:
            return value
    return None


def _validate_claims(claims: dict[str, Any], now: datetime) -> None:
    if claims.get("iss") != settings.auth_expected_issuer or not _claim_text(claims, "sub"):
        raise OidcAuthenticationError("Hosted identity claims are invalid.")

    audience = claims.get("aud")
    valid_audience = audience == settings.auth_client_id or (
        isinstance(audience, list) and settings.auth_client_id in audience
    )
    if not valid_audience:
        raise OidcAuthenticationError("Hosted identity audience is invalid.")

    expires_at = claims.get("exp")
    if not isinstance(expires_at, int) or expires_at <= int(now.timestamp()):
        raise OidcAuthenticationError("Hosted identity token is expired.")


def _token_exchange_error_message(result: dict[str, Any]) -> str:
    error = result.get("error")
    if isinstance(error, str) and error:
        details: list[str] = [f"error={error}"]
        suberror = result.get("suberror")
        if isinstance(suberror, str) and suberror:
            details.append(f"suberror={suberror}")
        correlation_id = result.get("correlation_id")
        if isinstance(correlation_id, str) and correlation_id:
            details.append(f"correlation_id={correlation_id}")
        return f"Hosted sign-in token exchange failed ({', '.join(details)})."
    return "Hosted sign-in did not return a verified identity."