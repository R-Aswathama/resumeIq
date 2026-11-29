"""Hermetic tests for OIDC transaction storage and callback claim validation."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from cryptography.fernet import Fernet
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401 - register all model metadata
from app.config import settings
from app.database import Base
from app.models import AuthLoginTransaction
from app.services.oidc import OidcAuthenticationError, begin_login, complete_login


class FakeOidcClient:
    def initiate_auth_code_flow(self, scopes, **kwargs):
        assert kwargs["response_mode"] == "query"
        return {
            "auth_uri": f"https://identity.example.test/authorize?state={kwargs['state']}",
            "state": kwargs["state"],
            "nonce": "fake-nonce",
            "code_verifier": "fake-code-verifier",
        }

    def acquire_token_by_auth_code_flow(self, auth_code_flow, auth_response, scopes=None, **kwargs):
        if auth_response.get("code") != "good-code":
            return {"error": "invalid_grant"}
        assert auth_response["state"] == auth_code_flow["state"]
        return {
            "id_token_claims": {
                "iss": "https://issuer.example.test/v2.0",
                "sub": "external-subject-oidc",
                "aud": "resumeiq-client-id",
                "exp": int(datetime(2026, 7, 18, tzinfo=timezone.utc).timestamp()) + 3600,
                "email": "oidc@example.test",
                "name": "OIDC Test",
            }
        }


@pytest.fixture
def db(tmp_path) -> Session:
    engine = create_engine(f"sqlite:///{tmp_path / 'oidc.db'}")
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


@pytest.fixture(autouse=True)
def oidc_settings(monkeypatch):
    monkeypatch.setattr(settings, "auth_authority", "https://identity.example.test/tenant")
    monkeypatch.setattr(settings, "auth_expected_issuer", "https://issuer.example.test/v2.0")
    monkeypatch.setattr(settings, "auth_client_id", "resumeiq-client-id")
    monkeypatch.setattr(settings, "auth_client_secret", "not-a-live-secret")
    monkeypatch.setattr(settings, "auth_redirect_uri", "http://localhost:8000/api/auth/callback")
    monkeypatch.setattr(settings, "auth_transaction_encryption_key", Fernet.generate_key().decode("utf-8"))


def test_login_transaction_encrypts_flow_and_creates_session(db: Session):
    now = datetime(2026, 7, 18, tzinfo=timezone.utc)
    client = FakeOidcClient()
    started = begin_login(db, return_path="/report/example/resume?tab=preview#education", now=now, client=client)
    db.commit()

    stored = db.query(AuthLoginTransaction).one()
    assert "fake-code-verifier" not in stored.flow_ciphertext
    assert stored.return_path == "/report/example/resume?tab=preview#education"

    state = started.authorization_url.split("state=", 1)[1]
    completed = complete_login(
        db,
        transaction_id=started.transaction_id,
        auth_response={"state": state, "code": "good-code"},
        now=now,
        client=client,
    )
    db.commit()

    assert completed.user.email == "oidc@example.test"
    assert completed.return_path == "/report/example/resume?tab=preview#education"
    assert completed.session.session_token
    assert db.query(AuthLoginTransaction).one().consumed_at.replace(tzinfo=timezone.utc) == now


def test_browser_binding_completes_login_when_transaction_cookie_is_missing(db: Session):
    now = datetime(2026, 7, 18, tzinfo=timezone.utc)
    browser_binding = "b" * 64
    client = FakeOidcClient()
    started = begin_login(db, return_path="/reports", browser_binding=browser_binding, now=now, client=client)
    db.commit()

    stored = db.query(AuthLoginTransaction).one()
    assert stored.browser_binding_digest != browser_binding

    state = started.authorization_url.split("state=", 1)[1]
    completed = complete_login(
        db,
        transaction_id=None,
        auth_response={"state": state, "code": "good-code"},
        browser_binding=browser_binding,
        now=now,
        client=client,
    )

    assert completed.return_path == "/reports"
    assert completed.session.session_token


def test_browser_binding_rejects_a_different_browser(db: Session):
    now = datetime(2026, 7, 18, tzinfo=timezone.utc)
    client = FakeOidcClient()
    started = begin_login(db, return_path="/", browser_binding="b" * 64, now=now, client=client)
    db.commit()

    state = started.authorization_url.split("state=", 1)[1]
    with pytest.raises(OidcAuthenticationError):
        complete_login(
            db,
            transaction_id=None,
            auth_response={"state": state, "code": "good-code"},
            browser_binding="c" * 64,
            now=now,
            client=client,
        )


def test_scope_list_excludes_msal_reserved_scopes(monkeypatch):
    monkeypatch.setattr(settings, "auth_scopes", "openid profile email offline_access custom.scope")

    assert settings.auth_scope_list == ["email", "custom.scope"]


def test_login_callback_rejects_wrong_state_and_replay(db: Session):
    now = datetime(2026, 7, 18, tzinfo=timezone.utc)
    client = FakeOidcClient()
    started = begin_login(db, return_path="https://attacker.example.test", now=now, client=client)
    db.commit()

    with pytest.raises(OidcAuthenticationError):
        complete_login(
            db,
            transaction_id=started.transaction_id,
            auth_response={"state": "wrong-state", "code": "good-code"},
            now=now,
            client=client,
        )

    state = started.authorization_url.split("state=", 1)[1]
    completed = complete_login(
        db,
        transaction_id=started.transaction_id,
        auth_response={"state": state, "code": "good-code"},
        now=now,
        client=client,
    )
    db.commit()
    assert completed.return_path == "/"

    with pytest.raises(OidcAuthenticationError):
        complete_login(
            db,
            transaction_id=started.transaction_id,
            auth_response={"state": state, "code": "good-code"},
            now=now + timedelta(seconds=1),
            client=client,
        )


def test_token_exchange_error_message_includes_safe_msal_fields(db: Session):
    now = datetime(2026, 7, 18, tzinfo=timezone.utc)
    client = FakeOidcClient()
    started = begin_login(db, return_path="/", now=now, client=client)
    db.commit()

    state = started.authorization_url.split("state=", 1)[1]
    with pytest.raises(OidcAuthenticationError) as error:
        complete_login(
            db,
            transaction_id=started.transaction_id,
            auth_response={"state": state, "code": "bad-code"},
            now=now,
            client=client,
        )

    assert "token exchange failed" in str(error.value)
    assert "error=invalid_grant" in str(error.value)