"""Session inspection and revocation endpoints.

Hosted OIDC login/callback endpoints are added only after the Entra External ID
tenant and Key Vault-backed client configuration are available.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.auth import (
    CurrentAuthContext,
    clear_auth_cookies,
    get_current_auth_context,
    login_transaction_cookie_secure,
    require_csrf,
    require_current_auth_context,
    set_auth_session_cookies,
)
from app.config import settings
from app.database import get_db
from app.schemas.auth import AuthStatusResponse, AuthenticatedUserResponse
from app.services.account_deletion import delete_user_account
from app.services.auth_sessions import revoke_session
from app.services.oidc import OidcAuthenticationError, OidcConfigurationError, begin_login, complete_login

router = APIRouter(prefix="/auth", tags=["auth"])
logger = logging.getLogger("resumeiq.auth")


@router.get("/status", response_model=AuthStatusResponse)
def auth_status() -> AuthStatusResponse:
    return AuthStatusResponse(
        sign_in_available=settings.auth_provider_configured,
        enforcement_mode=settings.auth_enforcement_mode,
    )


@router.get("/login")
def login(
    next: str | None = None,
    db: Session = Depends(get_db),
) -> Response:
    try:
        started = begin_login(db, return_path=next)
    except OidcConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Sign-in is not configured.") from exc

    db.commit()
    response = RedirectResponse(started.authorization_url, status_code=status.HTTP_302_FOUND)
    response.set_cookie(
        settings.auth_login_transaction_cookie_name,
        started.transaction_id,
        max_age=settings.auth_login_transaction_ttl_minutes * 60,
        path="/",
        secure=login_transaction_cookie_secure(),
        httponly=True,
        samesite="lax",
    )
    return response


@router.api_route("/callback", methods=["GET", "POST"])
async def callback(request: Request, db: Session = Depends(get_db)) -> Response:
    if request.method == "POST":
        form = await request.form()
        auth_response = {str(key): str(value) for key, value in form.items()}
    else:
        auth_response = {str(key): str(value) for key, value in request.query_params.items()}

    try:
        completed = complete_login(
            db,
            transaction_id=request.cookies.get(settings.auth_login_transaction_cookie_name),
            auth_response=auth_response,
        )
    except (OidcConfigurationError, OidcAuthenticationError) as exc:
        # The browser gets a generic failure while operators retain a safe
        # category/message; never log auth_response because it contains a code.
        logger.warning("Hosted sign-in callback rejected: %s", exc)
        db.rollback()
        response = RedirectResponse("/login?auth_error=sign-in-failed", status_code=status.HTTP_303_SEE_OTHER)
        clear_auth_cookies(response)
        return response

    db.commit()
    response = RedirectResponse(completed.return_path, status_code=status.HTTP_303_SEE_OTHER)
    set_auth_session_cookies(response, completed.session)
    response.delete_cookie(
        settings.auth_login_transaction_cookie_name,
        path="/",
        secure=login_transaction_cookie_secure(),
        httponly=True,
        samesite="lax",
    )
    return response


@router.get("/me", response_model=AuthenticatedUserResponse)
def current_user(context: CurrentAuthContext = Depends(require_current_auth_context)) -> AuthenticatedUserResponse:
    return AuthenticatedUserResponse(
        id=context.user.id,
        email=context.user.email,
        display_name=context.user.display_name,
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
def logout(
    request: Request,
    context: CurrentAuthContext | None = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> Response:
    if context is not None:
        require_csrf(request, context)
        revoke_session(context.session)
        db.commit()

    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_auth_cookies(response)
    return response


@router.delete("/account", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
def delete_account(
    request: Request,
    context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> Response:
    require_csrf(request, context)
    delete_user_account(db, context.user)
    db.commit()
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_auth_cookies(response)
    return response