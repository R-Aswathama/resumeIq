"""Session inspection and revocation endpoints.

Hosted OIDC login/callback endpoints are added only after the Entra External ID
tenant and Key Vault-backed client configuration are available.
"""
from __future__ import annotations

import logging
import json

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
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
from app.schemas.auth import (
    AuthStatusResponse,
    AuthenticatedUserResponse,
    BrowserLoginCompletionRequest,
)
from app.services.account_deletion import delete_user_account
from app.services.auth_sessions import revoke_session
from app.services.oidc import OidcAuthenticationError, OidcConfigurationError, begin_login, complete_login

router = APIRouter(prefix="/auth", tags=["auth"])
logger = logging.getLogger("uvicorn.error")


@router.get("/status", response_model=AuthStatusResponse)
def auth_status() -> AuthStatusResponse:
    resume_editor_available = (
        settings.resume_editor_enabled and settings.resume_renderer_configured
    )
    return AuthStatusResponse(
        sign_in_available=settings.auth_provider_configured,
        enforcement_mode=settings.auth_enforcement_mode,
        resume_editor_available=resume_editor_available,
        flexible_resume_builder_available=(
            resume_editor_available and settings.flexible_resume_builder_enabled
        ),
        resume_template_gallery_available=(
            resume_editor_available
            and settings.flexible_resume_builder_enabled
            and settings.resume_template_gallery_enabled
        ),
        resume_style_panel_available=(
            resume_editor_available
            and settings.flexible_resume_builder_enabled
            and settings.resume_template_gallery_enabled
            and settings.resume_style_panel_enabled
        ),
        cover_letter_available=(resume_editor_available and settings.cover_letter_enabled),
    )


@router.get("/login")
def login(
    next: str | None = None,
    browser_binding: str | None = None,
    db: Session = Depends(get_db),
) -> Response:
    try:
        started = begin_login(db, return_path=next, browser_binding=browser_binding)
    except OidcConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Sign-in is not configured.") from exc

    logger.info(
        "Hosted sign-in started: transaction_id=%s has_browser_binding=%s return_path=%s",
        started.transaction_id,
        bool(browser_binding),
        next or "/",
    )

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


def _browser_binding_completion_page(auth_response: dict[str, str]) -> HTMLResponse:
        payload = json.dumps({"state": auth_response["state"], "code": auth_response["code"]}).replace("<", "\\u003c")
        page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Completing sign-in</title></head>
<body><script>
(() => {{
    const storageKey = "resumeiq_oidc_browser_binding";
    const payload = {payload};
    const browserBinding = sessionStorage.getItem(storageKey);
    if (!browserBinding) {{
        window.location.replace("/login?auth_error=sign-in-failed&auth_reason=browser_binding_missing");
        return;
    }}
    fetch("/api/auth/complete", {{
        method: "POST",
        credentials: "same-origin",
        headers: {{ "Content-Type": "application/json" }},
        body: JSON.stringify({{ ...payload, browser_binding: browserBinding }}),
    }}).then(async (response) => {{
        if (!response.ok) {{
            const failure = await response.json().catch(() => ({{}}));
            const reason = typeof failure.reason === "string" ? failure.reason : "completion";
            throw new Error(reason);
        }}
        const result = await response.json();
        sessionStorage.removeItem(storageKey);
        window.location.replace(result.return_path);
    }}).catch((error) => {{
        sessionStorage.removeItem(storageKey);
        const reason = encodeURIComponent(error instanceof Error ? error.message : "completion");
        window.location.replace(`/login?auth_error=sign-in-failed&auth_reason=${{reason}}`);
    }});
}})();
</script></body></html>"""
        return HTMLResponse(
                page,
                headers={
                        "Cache-Control": "no-store",
                        "Content-Security-Policy": "default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; base-uri 'none'",
                        "Referrer-Policy": "no-referrer",
                },
        )


@router.api_route("/callback", methods=["GET", "POST"])
async def callback(request: Request, db: Session = Depends(get_db)) -> Response:
    if request.method == "POST":
        form = await request.form()
        auth_response = {str(key): str(value) for key, value in form.items()}
    else:
        auth_response = {str(key): str(value) for key, value in request.query_params.items()}

    if (
        request.cookies.get(settings.auth_login_transaction_cookie_name) is None
        and auth_response.get("state")
        and auth_response.get("code")
    ):
        return _browser_binding_completion_page(auth_response)

    try:
        completed = complete_login(
            db,
            transaction_id=request.cookies.get(settings.auth_login_transaction_cookie_name),
            auth_response=auth_response,
        )
    except (OidcConfigurationError, OidcAuthenticationError) as exc:
        reason = _auth_failure_reason(exc)
        # The browser gets a generic failure while operators retain a safe
        # category/message; never log auth_response because it contains a code.
        logger.warning(
            "Hosted sign-in callback rejected: reason=%s has_transaction_cookie=%s message=%s",
            reason,
            bool(request.cookies.get(settings.auth_login_transaction_cookie_name)),
            exc,
        )
        db.rollback()
        response = RedirectResponse(
            f"/login?auth_error=sign-in-failed&auth_reason={reason}",
            status_code=status.HTTP_303_SEE_OTHER,
        )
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


def _auth_failure_reason(exc: Exception) -> str:
    message = str(exc).lower()
    if "browser binding" in message:
        return "browser_binding"
    if "state" in message:
        return "state"
    if "transaction" in message:
        return "transaction"
    if "identity" in message or "token" in message:
        return "identity_token"
    return "completion"


@router.post("/complete")
def complete_browser_login(
    payload: BrowserLoginCompletionRequest,
    db: Session = Depends(get_db),
) -> Response:
    try:
        completed = complete_login(
            db,
            transaction_id=None,
            auth_response={"state": payload.state, "code": payload.code},
            browser_binding=payload.browser_binding,
        )
    except (OidcConfigurationError, OidcAuthenticationError) as exc:
        reason = _auth_failure_reason(exc)
        logger.warning("Browser-bound hosted sign-in completion rejected: %s", exc)
        db.rollback()
        response = JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "Sign-in could not be completed.", "reason": reason},
        )
        clear_auth_cookies(response)
        return response

    db.commit()
    response = JSONResponse({"return_path": completed.return_path})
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