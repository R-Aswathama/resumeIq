"""Hermetic tests for hosted identity mapping and opaque session persistence."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401 - register all model metadata
from app.database import Base
from app.models import AuthSession
from app.services.auth_sessions import (
    HostedIdentity,
    csrf_token_matches,
    get_active_session,
    get_or_create_user,
    issue_session,
    purge_expired_sessions,
    revoke_session,
)


@pytest.fixture
def db(tmp_path) -> Session:
    engine = create_engine(f"sqlite:///{tmp_path / 'auth-foundation.db'}")
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def test_hosted_identity_maps_to_one_internal_user(db: Session):
    first_login = get_or_create_user(
        db,
        HostedIdentity(
            issuer="https://login.example.test/tenant/v2.0",
            subject="external-subject-1",
            email="first@example.test",
            display_name="First Name",
        ),
    )
    second_login = get_or_create_user(
        db,
        HostedIdentity(
            issuer="https://login.example.test/tenant/v2.0",
            subject="external-subject-1",
            email="updated@example.test",
            display_name="Updated Name",
        ),
    )

    assert first_login.id == second_login.id
    assert second_login.email == "updated@example.test"
    assert second_login.display_name == "Updated Name"


def test_session_persists_only_digests_and_supports_revocation(db: Session):
    user = get_or_create_user(
        db,
        HostedIdentity(issuer="https://issuer.example.test", subject="subject-1"),
    )
    now = datetime(2026, 7, 18, tzinfo=timezone.utc)
    issued = issue_session(db, user.id, now=now, ttl=timedelta(hours=1))
    db.commit()

    stored = db.query(AuthSession).one()
    assert stored.token_digest != issued.session_token
    assert stored.csrf_token_digest != issued.csrf_token
    assert get_active_session(db, issued.session_token, now=now) is not None
    assert csrf_token_matches(stored, issued.csrf_token)
    assert not csrf_token_matches(stored, "wrong-token")

    revoke_session(stored, now=now)
    db.commit()
    assert get_active_session(db, issued.session_token, now=now) is None


def test_expired_sessions_are_unavailable_and_can_be_purged(db: Session):
    user = get_or_create_user(
        db,
        HostedIdentity(issuer="https://issuer.example.test", subject="subject-2"),
    )
    now = datetime(2026, 7, 18, tzinfo=timezone.utc)
    issued = issue_session(db, user.id, now=now, ttl=timedelta(minutes=1))
    db.commit()

    expired_at = now + timedelta(minutes=2)
    assert get_active_session(db, issued.session_token, now=expired_at) is None
    assert purge_expired_sessions(db, now=expired_at) == 1
    db.commit()
    assert db.query(AuthSession).count() == 0