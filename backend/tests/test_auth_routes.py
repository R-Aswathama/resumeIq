"""HTTP-level tests for opaque-session resolution, logout, and login boundaries."""
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.database import SessionLocal
from app.main import app
from app.config import settings
from app.services.auth_sessions import HostedIdentity, get_active_session, get_or_create_user, issue_session
from app.services.oidc import OidcAuthenticationError, OidcConfigurationError, OidcLoginStart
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


def test_auth_status_does_not_expose_provider_secrets():
    with TestClient(app) as client:
        response = client.get("/api/auth/status")

    assert response.status_code == 200
    assert response.json() == {"sign_in_available": False, "enforcement_mode": "disabled"}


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
    monkeypatch.setattr(routes_auth, "begin_login", lambda db, return_path: started)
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


def test_login_transaction_cookie_is_secure_in_production(monkeypatch):
    started = OidcLoginStart(
        transaction_id="production-login-transaction-id",
        authorization_url="https://identity.example.test/authorize",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
    )
    monkeypatch.setattr(routes_auth, "begin_login", lambda db, return_path: started)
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
        response = client.get("/api/auth/callback?code=do-not-log-this&state=test", follow_redirects=False)

    assert response.status_code == 303
    assert response.headers["location"] == "/login?auth_error=sign-in-failed"
    assert warnings == ["Hosted sign-in callback rejected: Hosted identity token is expired."]
    assert "do-not-log-this" not in warnings[0]