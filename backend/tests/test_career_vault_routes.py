"""Integration tests for Career Vault storage and AI Resume Upgrade routes."""
from __future__ import annotations

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401
from app.config import settings
from app.database import Base, get_db
from app.main import app
from app.models.career_vault import CareerVault
from app.models.user import User
from app.schemas.resume import StructuredResume
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session


@pytest.fixture
def session_factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'vault-routes.db'}")
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    try:
        yield factory
    finally:
        engine.dispose()


@pytest.fixture
def client(session_factory) -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db, None)



def _create_user_with_session(session_factory, subject: str, email: str | None = None):
    with session_factory() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(
                issuer="https://issuer.example.test",
                subject=subject,
                email=email or f"{subject}@example.test",
            ),
        )
        issued = issue_session(db, user.id)
        db.commit()
        return user.id, issued.session_token, issued.csrf_token


def _csrf_headers(token: str) -> dict[str, str]:
    return {"Origin": "http://localhost:5173", "X-CSRF-Token": token}


def _sample_resume() -> dict:
    return {
        "contact": {
            "full_name": "Jane Developer",
            "email": "jane@example.test",
        },
        "summary": "Experienced backend engineer specializing in distributed systems.",
        "experience": [
            {
                "id": "exp-1",
                "organization": "Acme Cloud",
                "title": "Senior Software Engineer",
                "bullets": [
                    {
                        "id": "exp-1-bullet-1",
                        "text": "Optimized database performance and query execution.",
                    }
                ],
            }
        ],
        "education": [],
        "skills": [],
        "projects": [],
    }


def test_vault_get_requires_sign_in(client):
    response = client.get("/api/vault")
    assert response.status_code == 401
    assert response.json()["detail"] == "Sign in is required."


def test_vault_get_empty_default(client, session_factory):
    _, session_token, _ = _create_user_with_session(session_factory, "vault-new-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    response = client.get("/api/vault")
    assert response.status_code == 200
    data = response.json()
    assert data["raw_content"] == ""
    assert data["updated_at"] is None


def test_vault_put_requires_csrf(client, session_factory):
    _, session_token, _ = _create_user_with_session(session_factory, "vault-csrf-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    response = client.put("/api/vault", json={"raw_content": "My raw notes without CSRF"})
    assert response.status_code == 403


def test_vault_put_and_get_persistence(client, session_factory):
    user_id, session_token, csrf_token = _create_user_with_session(session_factory, "vault-save-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    vault_notes = (
        "Microsoft Software Engineer (2.5 years):\n"
        "- Scaled distributed query pipeline to 2M daily queries, cutting p99 latency by 45%.\n"
        "- Migrated 15 legacy microservices to Kubernetes, reducing cloud spend by $120k annually."
    )

    put_response = client.put(
        "/api/vault",
        json={"raw_content": vault_notes},
        headers=_csrf_headers(csrf_token),
    )
    assert put_response.status_code == 200
    put_data = put_response.json()
    assert put_data["raw_content"] == vault_notes
    assert put_data["updated_at"] is not None

    get_response = client.get("/api/vault")
    assert get_response.status_code == 200
    get_data = get_response.json()
    assert get_data["raw_content"] == vault_notes
    assert get_data["updated_at"] == put_data["updated_at"]


def test_vault_user_isolation(client, session_factory):
    _, user_a_session, user_a_csrf = _create_user_with_session(session_factory, "user-a")
    _, user_b_session, _ = _create_user_with_session(session_factory, "user-b")

    # User A saves confidential career notes
    client.cookies.set(settings.auth_session_cookie_name, user_a_session)
    client.put(
        "/api/vault",
        json={"raw_content": "User A secret brag sheet"},
        headers=_csrf_headers(user_a_csrf),
    )

    # User B fetches vault
    client.cookies.set(settings.auth_session_cookie_name, user_b_session)
    response_b = client.get("/api/vault")
    assert response_b.status_code == 200
    assert response_b.json()["raw_content"] == ""


def test_vault_upgrade_resume_empty_vault(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "empty-vault-upgrade")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    response = client.post(
        "/api/vault/upgrade-resume",
        json={
            "resume": _sample_resume(),
            "target_role": "Staff Backend Engineer",
            "job_description": "We need distributed systems expertise.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["upgrades"] == []
    assert data["vault_word_count"] == 0
    assert len(data["metric_prompts"]) > 0
    assert "empty" in data["metric_prompts"][0]["question"].lower()


def test_vault_upgrade_resume_with_vault_notes(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "active-vault-upgrade")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    vault_notes = (
        "Acme Cloud contributions:\n"
        "- Scaled database indexing to support 2M daily queries, cutting p99 latency by 45%.\n"
        "- Mentored 4 junior engineers on distributed consensus."
    )
    client.put(
        "/api/vault",
        json={"raw_content": vault_notes},
        headers=_csrf_headers(csrf_token),
    )

    response = client.post(
        "/api/vault/upgrade-resume",
        json={
            "resume": _sample_resume(),
            "target_role": "Senior Distributed Systems Engineer",
            "job_description": "Seeking engineers who optimize databases at scale and reduce latency.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["vault_word_count"] > 0
    assert len(data["upgrades"]) > 0
    upgrade = data["upgrades"][0]
    assert upgrade["section"] == "experience"
    assert "Optimized database performance" in upgrade["original"]
    assert "45%" in upgrade["improved"] or "2M" in upgrade["improved"]
    assert len(upgrade["metrics_added"]) > 0
    assert len(upgrade["vault_source_excerpt"]) > 0
