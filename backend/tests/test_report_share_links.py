"""Owner-managed share tokens are separate from report identifiers."""
from __future__ import annotations

from collections.abc import Generator
from copy import deepcopy
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401 - register all model metadata
from app.config import settings
from app.database import Base, get_db
from app.main import app
from app.models import Analysis, ReportShareLink, ResumeDocument
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session
from app.services.evidence_mapping import build_evidence_context
from app.services.report_share_links import create_share_link, resolve_active_share_link


_RESUME = "Taylor Candidate\nBackend Engineer\nSkills: Python, PostgreSQL, Docker, Azure."
_JD = "Backend Engineer. Requirements: Python, PostgreSQL, Docker, Azure, REST APIs."
_ORIGIN = "http://localhost:5173"


@pytest.fixture
def session_factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'report-share-links.db'}")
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


def _session_for(session_factory, subject: str) -> tuple[str, str]:
    with session_factory() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(issuer="https://issuer.example.test", subject=subject),
        )
        issued = issue_session(db, user.id)
        db.commit()
        return issued.session_token, issued.csrf_token


def _create_owned_report(client: TestClient, session_token: str, csrf_token: str) -> str:
    client.cookies.set(settings.auth_session_cookie_name, session_token)
    response = client.post(
        "/api/analyze",
        files={"resume": ("resume.txt", _RESUME.encode(), "text/plain")},
        data={"jd_text": _JD},
        headers={"Origin": _ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 200, response.text
    return response.json()["id"]


@pytest.mark.parametrize("evidence_enabled", [False, True])
def test_owner_can_create_read_and_revoke_a_share_token(monkeypatch, client, session_factory, evidence_enabled):
    monkeypatch.setattr(settings, "auth_enforcement_mode", "required")
    monkeypatch.setattr(settings, "requirement_evidence_enabled", evidence_enabled)
    session_token, csrf_token = _session_for(session_factory, "share-owner")
    report_id = _create_owned_report(client, session_token, csrf_token)

    with session_factory() as db:
        report = db.query(Analysis).filter(Analysis.id == report_id).one()
        db.add(
            ResumeDocument(
                id="private-shared-resume",
                analysis_id=report.id,
                user_id=report.user_id,
                source_data={"contact": {"full_name": "Private Candidate"}},
                proposals=[{"id": "private-proposal"}],
                saved_data={"contact": {"full_name": "Private Edited Candidate"}},
                saved_decisions=[{"proposal_id": "private-proposal", "state": "applied"}],
            )
        )
        db.commit()

    with session_factory() as db:
        row = db.get(Analysis, report_id)
        data = dict(row.result)
        data["future_private_field"] = "private canary"
        data["company_scoring"] = {"notes": "private canary"}
        if evidence_enabled:
            mapping = build_evidence_context(
                "Experience\nBuilt production APIs in Python for the billing team.",
                "Required skills\nExperience building production APIs in Python is required.",
            ).report.model_dump()
            item = deepcopy(mapping["requirements"][0])
            item.update(id="private-gap", topic="private canary", match_status="needs_clarification")
            mapping["requirements"].append(item)
            mapping["requirements"][0]["requirement"]["future_private_field"] = "private canary"
            data["requirement_evidence"] = mapping
        row.result = data
        db.commit()

    created = client.post(
        f"/api/reports/{report_id}/share-links",
        headers={"Origin": _ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert created.status_code == 201, created.text
    share_link = created.json()

    with session_factory() as db:
        stored = db.query(ReportShareLink).one()
        assert stored.token_digest != share_link["token"]

    client.cookies.clear()
    shared = client.get(f"/api/share/{share_link['token']}")
    assert shared.status_code == 200
    showcase = client.get(f"/api/showcase/{share_link['token']}")
    assert showcase.status_code == 200
    assert showcase.json() == shared.json()
    assert set(shared.json()) == {"demo", "result"}
    assert set(shared.json()["result"]) == {
        "candidate_name", "target_role", "target_company", "level_fit", "level_fit_note",
        "overall_match", "ats_score", "strengths", "summary", "requirement_evidence",
    }
    assert "private canary" not in shared.text
    assert "private-gap" not in shared.text
    assert "private-shared-resume" not in shared.text
    assert shared.headers["Cache-Control"] == "private, no-store"
    mapping = shared.json()["result"]["requirement_evidence"]
    assert (mapping is not None) == evidence_enabled
    if evidence_enabled:
        assert mapping["requirements"]
        assert all(item["match_status"] == "potential_support" and item["resume_evidence"] for item in mapping["requirements"])
    assert datetime.fromisoformat(share_link["expires_at"]).utcoffset() == timedelta(0)
    # Scorecard, strengths, and summary are preserved for candidate showcase
    assert shared.json()["result"]["overall_match"] > 0
    assert len(shared.json()["result"]["strengths"]) > 0

    client.cookies.set(settings.auth_session_cookie_name, session_token)
    revoked = client.delete(
        f"/api/reports/{report_id}/share-links/{share_link['id']}",
        headers={"Origin": _ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert revoked.status_code == 204

    client.cookies.clear()
    assert client.get(f"/api/share/{share_link['token']}").status_code == 404
    assert client.get(f"/api/showcase/{share_link['token']}").status_code == 404


def test_foreign_user_cannot_manage_another_users_share_links(monkeypatch, client, session_factory):
    monkeypatch.setattr(settings, "auth_enforcement_mode", "required")
    owner_token, owner_csrf = _session_for(session_factory, "share-owner-two")
    other_token, other_csrf = _session_for(session_factory, "share-other")
    report_id = _create_owned_report(client, owner_token, owner_csrf)

    client.cookies.set(settings.auth_session_cookie_name, other_token)
    response = client.post(
        f"/api/reports/{report_id}/share-links",
        headers={"Origin": _ORIGIN, "X-CSRF-Token": other_csrf},
    )
    assert response.status_code == 404


def test_expired_share_token_cannot_resolve(session_factory):
    with session_factory() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(issuer="https://issuer.example.test", subject="expired-share-owner"),
        )
        analysis = Analysis(
            id="expired-share-report",
            candidate_name="Expiry Test",
            overall_match=75,
            provider="mock",
            result={
                "resume_score": 75,
                "ats_score": 75,
                "experience_match": 75,
                "overall_match": 75,
                "interview_probability": 75,
                "interview_risk": "Low",
                "referral_ready": True,
                "referral_recommendation": "Recommended",
                "referral_reason": "Test",
                "summary": "Test",
            },
            user_id=user.id,
        )
        db.add(analysis)
        db.flush()
        now = datetime(2026, 7, 18, tzinfo=timezone.utc)
        issued = create_share_link(db, analysis.id, now=now, ttl=timedelta(minutes=1))
        db.commit()

        assert resolve_active_share_link(db, issued.token, now=now) is not None
        assert resolve_active_share_link(db, issued.token, now=now + timedelta(minutes=2)) is None