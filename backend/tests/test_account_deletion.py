"""Account deletion removes only the authenticated user's owned data."""
from __future__ import annotations

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401 - register all model metadata
from app.config import settings
from app.database import Base, get_db
from app.main import app
from app.models import Analysis, AuthSession, FeedbackSubmission, ReportShareLink, ResumeDocument, User
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session
from app.services.report_share_links import create_share_link


@pytest.fixture
def session_factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'account-deletion.db'}")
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


def _user_with_report(session_factory, subject: str) -> tuple[str, str, str]:
    with session_factory() as db:
        user = get_or_create_user(db, HostedIdentity(issuer="https://issuer.example.test", subject=subject))
        analysis = Analysis(
            id=f"report-{subject}"[:32],
            candidate_name="Deletion Test",
            target_company="ResumeIQ",
            target_role="Backend Engineer",
            overall_match=80,
            provider="mock",
            result={
                "resume_score": 80,
                "ats_score": 80,
                "experience_match": 80,
                "overall_match": 80,
                "interview_probability": 80,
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
        db.add(
            ResumeDocument(
                id=f"resume-{subject}"[:32],
                analysis_id=analysis.id,
                user_id=user.id,
                source_data={"contact": {"full_name": "Deletion Test"}},
                proposals=[],
            )
        )
        db.add(
            ResumeDocument(
                id=f"standalone-{subject}"[:32],
                analysis_id=None,
                user_id=user.id,
                source_data={"contact": {"full_name": "Standalone Resume"}},
                proposals=[],
            )
        )
        db.add(
            FeedbackSubmission(
                id=f"feedback-{subject}"[:32],
                user_id=user.id,
                category="idea",
                message="Keep this feedback attached to its owner.",
            )
        )
        create_share_link(db, analysis.id)
        issued = issue_session(db, user.id)
        db.commit()
        return issued.session_token, issued.csrf_token, user.id


def test_account_deletion_removes_only_current_users_data(client, session_factory):
    owner_token, owner_csrf, owner_id = _user_with_report(session_factory, "delete-owner")
    _, _, other_id = _user_with_report(session_factory, "delete-other")

    client.cookies.set(settings.auth_session_cookie_name, owner_token)
    response = client.delete(
        "/api/auth/account",
        headers={"Origin": "http://localhost:5173", "X-CSRF-Token": owner_csrf},
    )

    assert response.status_code == 204
    with session_factory() as db:
        assert db.query(User).filter(User.id == owner_id).count() == 0
        assert db.query(Analysis).filter(Analysis.user_id == owner_id).count() == 0
        assert db.query(ResumeDocument).filter(ResumeDocument.user_id == owner_id).count() == 0
        assert db.query(ReportShareLink).count() == 1
        assert db.query(FeedbackSubmission).filter(FeedbackSubmission.user_id == owner_id).count() == 0
        assert db.query(AuthSession).filter(AuthSession.user_id == owner_id).count() == 0
        assert db.query(User).filter(User.id == other_id).count() == 1
        assert db.query(Analysis).filter(Analysis.user_id == other_id).count() == 1
        assert db.query(ResumeDocument).filter(ResumeDocument.user_id == other_id).count() == 2
        assert db.query(FeedbackSubmission).filter(FeedbackSubmission.user_id == other_id).count() == 1