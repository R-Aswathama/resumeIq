"""HTTP-level tests for opaque-session resolution, logout, and login boundaries."""
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.config import settings
from app.services.auth_sessions import HostedIdentity, IssuedSession, get_active_session, get_or_create_user, issue_session
from app.services.oidc import OidcAuthenticationError, OidcConfigurationError, OidcLoginCompletion, OidcLoginStart
from app.api import routes_auth


def _issued_cookie() -> tuple[str, str, str]:
    with SessionLocal() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(
                issuer="https://issuer.example.test",
                subject="route-test-subject",
                email="route-test@example.test",
                display_name="Route Test",
            ),
        )
        issued = issue_session(db, user.id)
        db.commit()
        return issued.session_token, issued.csrf_token, user.id


def test_me_requires_an_opaque_session_cookie():
    with TestClient(app) as client:
        response = client.get("/api/auth/me")

    assert response.status_code == 401


def test_auth_status_does_not_expose_provider_secrets(monkeypatch):
    monkeypatch.setattr(settings, "auth_authority", None)
    monkeypatch.setattr(settings, "resume_editor_enabled", False)
    with TestClient(app) as client:
        response = client.get("/api/auth/status")

    assert response.status_code == 200
    assert response.json() == {
        "sign_in_available": False,
        "enforcement_mode": "disabled",
        "resume_editor_available": False,
        "flexible_resume_builder_available": False,
        "resume_template_gallery_available": False,
        "resume_style_panel_available": False,
        "cover_letter_available": False,
    }


def test_cover_letter_status_requires_the_resume_editor(monkeypatch):
    monkeypatch.setattr(settings, "resume_editor_enabled", True)
    monkeypatch.setattr(settings, "resume_renderer_url", "http://localhost:8081")
    monkeypatch.setattr(settings, "cover_letter_enabled", True)

    with TestClient(app) as client:
        available = client.get("/api/auth/status")
        monkeypatch.setattr(settings, "resume_editor_enabled", False)
        unavailable = client.get("/api/auth/status")

    assert available.json()["cover_letter_available"] is True
    assert unavailable.json()["cover_letter_available"] is False


def test_flexible_builder_status_requires_the_resume_editor(monkeypatch):
    monkeypatch.setattr(settings, "resume_editor_enabled", True)
    monkeypatch.setattr(settings, "resume_renderer_url", "http://localhost:8081")
    monkeypatch.setattr(settings, "flexible_resume_builder_enabled", True)

    with TestClient(app) as client:
        available = client.get("/api/auth/status")
        monkeypatch.setattr(settings, "resume_editor_enabled", False)
        unavailable = client.get("/api/auth/status")

    assert available.json()["flexible_resume_builder_available"] is True
    assert unavailable.json()["flexible_resume_builder_available"] is False


def test_template_gallery_status_requires_the_flexible_builder(monkeypatch):
    monkeypatch.setattr(settings, "resume_editor_enabled", True)
    monkeypatch.setattr(settings, "resume_renderer_url", "http://localhost:8081")
    monkeypatch.setattr(settings, "flexible_resume_builder_enabled", True)
    monkeypatch.setattr(settings, "resume_template_gallery_enabled", True)

    with TestClient(app) as client:
        available = client.get("/api/auth/status")
        monkeypatch.setattr(settings, "flexible_resume_builder_enabled", False)
        unavailable = client.get("/api/auth/status")

    assert available.json()["resume_template_gallery_available"] is True
    assert unavailable.json()["resume_template_gallery_available"] is False


def test_style_panel_status_requires_the_template_gallery(monkeypatch):
    monkeypatch.setattr(settings, "resume_editor_enabled", True)
    monkeypatch.setattr(settings, "resume_renderer_url", "http://localhost:8081")
    monkeypatch.setattr(settings, "flexible_resume_builder_enabled", True)
    monkeypatch.setattr(settings, "resume_template_gallery_enabled", True)
    monkeypatch.setattr(settings, "resume_style_panel_enabled", True)

    with TestClient(app) as client:
        available = client.get("/api/auth/status")
        monkeypatch.setattr(settings, "resume_template_gallery_enabled", False)
        unavailable = client.get("/api/auth/status")

    assert available.json()["resume_style_panel_available"] is True
    assert unavailable.json()["resume_style_panel_available"] is False


def test_me_resolves_the_server_side_session_user():
    session_token, _, user_id = _issued_cookie()

    with TestClient(app) as client:
        client.cookies.set("resumeiq_session", session_token)
        response = client.get("/api/auth/me")

    assert response.status_code == 200
    assert response.json() == {
        "id": user_id,
        "email": "route-test@example.test",
        "display_name": "Route Test",
    }


def test_logout_revokes_the_server_side_session_and_clears_cookie():
    session_token, csrf_token, _ = _issued_cookie()

    with TestClient(app) as client:
        client.cookies.set("resumeiq_session", session_token)
        response = client.post(
            "/api/auth/logout",
            headers={"Origin": "http://localhost:5173", "X-CSRF-Token": csrf_token},
        )

    assert response.status_code == 204
    assert "resumeiq_session=" in response.headers["set-cookie"]

    with SessionLocal() as db:
        assert get_active_session(db, session_token) is None


def test_logout_allows_same_origin_host_even_when_not_in_static_allowlist():
    session_token, csrf_token, _ = _issued_cookie()

    with TestClient(
        app,
        base_url="https://resumeiq-test-app.agreeablesky-ef13cc27.eastus.azurecontainerapps.io",
    ) as client:
        client.cookies.set("resumeiq_session", session_token)
        response = client.post(
            "/api/auth/logout",
            headers={
                "Origin": "https://resumeiq-test-app.agreeablesky-ef13cc27.eastus.azurecontainerapps.io",
                "X-CSRF-Token": csrf_token,
            },
        )

    assert response.status_code == 204


def test_logout_allows_forwarded_https_origin_for_proxied_host():
    session_token, csrf_token, _ = _issued_cookie()

    with TestClient(app, base_url="http://internal.resumeiq") as client:
        client.cookies.set("resumeiq_session", session_token)
        response = client.post(
            "/api/auth/logout",
            headers={
                "Host": "resumeiq-test-app.agreeablesky-ef13cc27.eastus.azurecontainerapps.io",
                "Origin": "https://resumeiq-test-app.agreeablesky-ef13cc27.eastus.azurecontainerapps.io",
                "X-Forwarded-Proto": "https",
                "X-CSRF-Token": csrf_token,
            },
        )

    assert response.status_code == 204


def test_logout_rejects_missing_or_invalid_csrf_token():
    session_token, _, _ = _issued_cookie()

    with TestClient(app) as client:
        client.cookies.set("resumeiq_session", session_token)
        response = client.post("/api/auth/logout", headers={"Origin": "http://localhost:5173"})

    assert response.status_code == 403
    with SessionLocal() as db:
        assert get_active_session(db, session_token) is not None


def test_login_fails_closed_when_hosted_identity_is_not_configured():
    with TestClient(app) as client:
        response = client.get("/api/auth/login", follow_redirects=False)

    assert response.status_code == 503
    assert response.json() == {"detail": "Sign-in is not configured."}


def test_login_sets_a_short_lived_http_only_transaction_cookie(monkeypatch):
    started = OidcLoginStart(
        transaction_id="login-transaction-id",
        authorization_url="https://identity.example.test/authorize",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    monkeypatch.setattr(routes_auth, "begin_login", lambda db, return_path, browser_binding=None: started)
    monkeypatch.setattr(settings, "auth_login_transaction_ttl_minutes", 10)

    with TestClient(app) as client:
        response = client.get("/api/auth/login?next=/reports", follow_redirects=False)

    assert response.status_code == 302
    assert response.headers["location"] == started.authorization_url
    cookie = response.headers["set-cookie"]
    assert "resumeiq_login=login-transaction-id" in cookie
    assert "HttpOnly" in cookie
    assert "Max-Age=600" in cookie
    assert "SameSite=lax" in cookie
    assert "Secure" not in cookie


def test_callback_without_transaction_cookie_uses_browser_binding_page():
    with TestClient(app) as client:
        response = client.get("/api/auth/callback?state=test-state&code=test-code", follow_redirects=False)

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert "/api/auth/complete" in response.text
    assert "resumeiq_oidc_browser_binding" in response.text


def test_browser_binding_completion_sets_an_opaque_session(monkeypatch):
    captured: dict[str, object] = {}
    issued = IssuedSession(
        session_token="browser-fallback-session",
        csrf_token="browser-fallback-csrf",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
    )

    def complete_with_binding(db, *, transaction_id, auth_response, browser_binding, **kwargs):
        captured.update(
            transaction_id=transaction_id,
            auth_response=auth_response,
            browser_binding=browser_binding,
        )
        return OidcLoginCompletion(user=None, session=issued, return_path="/reports")

    monkeypatch.setattr(routes_auth, "complete_login", complete_with_binding)

    with TestClient(app) as client:
        response = client.post(
            "/api/auth/complete",
            json={
                "state": "browser-bound-state",
                "code": "browser-bound-code",
                "browser_binding": "b" * 64,
            },
        )

    assert response.status_code == 200
    assert response.json() == {"return_path": "/reports"}
    assert captured == {
        "transaction_id": None,
        "auth_response": {"state": "browser-bound-state", "code": "browser-bound-code"},
        "browser_binding": "b" * 64,
    }
    assert "resumeiq_session=browser-fallback-session" in response.headers["set-cookie"]


def test_cookie_bound_callback_sets_an_opaque_session(monkeypatch):
    issued = IssuedSession(
        session_token="cookie-bound-session",
        csrf_token="cookie-bound-csrf",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=1),
    )

    def complete_with_cookie(db, *, transaction_id, auth_response, **kwargs):
        assert transaction_id == "cookie-bound-transaction"
        assert auth_response == {"state": "cookie-bound-state", "code": "cookie-bound-code"}
        return OidcLoginCompletion(user=None, session=issued, return_path="/reports")

    monkeypatch.setattr(routes_auth, "complete_login", complete_with_cookie)

    with TestClient(app) as client:
        client.cookies.set(settings.auth_login_transaction_cookie_name, "cookie-bound-transaction")
        response = client.get(
            "/api/auth/callback?state=cookie-bound-state&code=cookie-bound-code",
            follow_redirects=False,
        )

    assert response.status_code == 303
    assert response.headers["location"] == "/reports"
    assert "resumeiq_session=cookie-bound-session" in response.headers["set-cookie"]


def test_login_transaction_cookie_is_secure_in_production(monkeypatch):
    started = OidcLoginStart(
        transaction_id="production-login-transaction-id",
        authorization_url="https://identity.example.test/authorize",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    monkeypatch.setattr(routes_auth, "begin_login", lambda db, return_path, browser_binding=None: started)
    monkeypatch.setattr(settings, "environment", "production")

    with TestClient(app) as client:
        response = client.get("/api/auth/login", follow_redirects=False)

    cookie = response.headers["set-cookie"]
    assert "SameSite=lax" in cookie
    assert "Secure" in cookie


def test_callback_logs_safe_failure_without_authorization_code(monkeypatch):
    def reject_login(*args, **kwargs):
        raise OidcAuthenticationError("Hosted identity token is expired.")

    warnings: list[str] = []

    def capture_warning(message, *args):
        warnings.append(message % args)

    monkeypatch.setattr(routes_auth, "complete_login", reject_login)
    monkeypatch.setattr(routes_auth.logger, "warning", capture_warning)

    with TestClient(app) as client:
        client.cookies.set(settings.auth_login_transaction_cookie_name, "test-transaction")
        response = client.get("/api/auth/callback?code=do-not-log-this&state=test", follow_redirects=False)

    assert response.status_code == 303
    assert response.headers["location"] == "/login?auth_error=sign-in-failed&auth_reason=identity_token"
    assert warnings == [
        "Hosted sign-in callback rejected: reason=identity_token has_transaction_cookie=True "
        "message=Hosted identity token is expired."
    ]
    assert "do-not-log-this" not in warnings[0]