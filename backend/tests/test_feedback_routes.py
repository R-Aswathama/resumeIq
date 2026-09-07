"""Product feedback accepts low-friction guest input without losing account ownership."""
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
from app.models import Analysis, FeedbackSubmission, SuggestionFeedback
from app.schemas import AnalysisResult
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session
from app.services.ratelimit import SlidingWindowRateLimiter
import app.services.ratelimit as ratelimit


_ORIGIN = "http://localhost:5173"


@pytest.fixture
def session_factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'feedback.db'}")
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    try:
        yield factory
    finally:
        engine.dispose()


@pytest.fixture
def client(session_factory, monkeypatch) -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(ratelimit, "_feedback_limiter", SlidingWindowRateLimiter(5, 3600))
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db, None)


def _session_for(session_factory) -> tuple[str, str, str]:
    with session_factory() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(issuer="https://issuer.example.test", subject="feedback-user"),
        )
        issued = issue_session(db, user.id)
        db.commit()
        return issued.session_token, issued.csrf_token, user.id


def _quality_result() -> dict:
    return AnalysisResult.model_validate({
        "resume_score": 60,
        "ats_score": 55,
        "experience_match": 50,
        "overall_match": 52,
        "interview_probability": 45,
        "interview_risk": "Medium",
        "referral_ready": False,
        "referral_recommendation": "Not Yet",
        "referral_reason": "Synthetic test result.",
        "strengths": [],
        "missing_skills": [],
        "missing_projects": [],
        "bullet_improvements": [],
        "resume_additions": [],
        "roadmap": [],
        "interview_questions": [],
        "summary": "Synthetic report.",
        "evaluated_suggestions": [{
            "suggestion": {
                "id": "missing-skill-1",
                "category": "missing_skill",
                "text": "If you have hands-on experience with Kubernetes, add a specific example.",
                "reason": "Kubernetes appears in the job description.",
                "evidence": [{"source": "job_description", "locator": "Job description", "excerpt": "Kubernetes"}],
                "priority": "high",
                "confidence": 0.9,
            },
            "evaluation": {
                "groundedness": 95,
                "role_relevance": 95,
                "actionability": 90,
                "clarity": 90,
                "hallucination_risk": 10,
                "passed": True,
                "flags": [],
                "explanation": "Evidence checked.",
            },
            "verification_status": "verified",
        }],
        "suggestion_quality": {
            "status": "verified",
            "evaluator": "deterministic",
            "evaluated_count": 1,
            "verified_count": 1,
            "needs_review_count": 0,
            "rejected_count": 0,
            "unverified_count": 0,
        },
    }).model_dump(mode="json")


def test_guest_feedback_is_normalized_and_persisted(client, session_factory):
    response = client.post(
        "/api/feedback",
        json={
            "category": "idea",
            "message": "  Add a way to compare two saved reports.  ",
            "contact_email": "  USER@Example.com ",
            "page_path": "/share/private-bearer-token",
        },
    )

    assert response.status_code == 201, response.text
    assert set(response.json()) == {"id", "created_at"}
    with session_factory() as db:
        stored = db.query(FeedbackSubmission).one()
        assert stored.user_id is None
        assert stored.message == "Add a way to compare two saved reports."
        assert stored.contact_email == "user@example.com"
        assert stored.page_path == "/share/:token"
        assert stored.status == "new"


def test_signed_in_feedback_requires_csrf_and_records_owner(client, session_factory):
    session_token, csrf_token, user_id = _session_for(session_factory)
    client.cookies.set(settings.auth_session_cookie_name, session_token)
    payload = {"category": "problem", "message": "The report page is difficult to scan."}

    rejected = client.post("/api/feedback", json=payload)
    assert rejected.status_code == 403

    response = client.post(
        "/api/feedback",
        json=payload,
        headers={"Origin": _ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 201, response.text
    with session_factory() as db:
        stored = db.query(FeedbackSubmission).one()
        assert stored.user_id == user_id


def test_owner_feedback_on_evaluated_suggestion_stores_only_the_edit_signal(client, session_factory):
    session_token, csrf_token, user_id = _session_for(session_factory)
    report_id = "quality-feedback-report"
    with session_factory() as db:
        db.add(Analysis(
            id=report_id,
            user_id=user_id,
            result=_quality_result(),
            overall_match=52,
        ))
        db.commit()

    client.cookies.set(settings.auth_session_cookie_name, session_token)
    rejected = client.post(
        f"/api/reports/{report_id}/suggestion-feedback",
        json={"suggestion_id": "missing-skill-1", "action": "accepted"},
    )
    assert rejected.status_code == 403

    response = client.post(
        f"/api/reports/{report_id}/suggestion-feedback",
        json={
            "suggestion_id": "missing-skill-1",
            "action": "edited",
            "edited_text": "I changed this to describe my lab project.",
        },
        headers={"Origin": _ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert response.status_code == 201, response.text
    with session_factory() as db:
        stored = db.query(SuggestionFeedback).one()
        assert stored.analysis_id == report_id
        assert stored.user_id == user_id
        assert stored.action == "edited"
        assert stored.edited_text_length == len("I changed this to describe my lab project.")
        assert not hasattr(stored, "edited_text")

    unknown = client.post(
        f"/api/reports/{report_id}/suggestion-feedback",
        json={"suggestion_id": "not-real", "action": "incorrect"},
        headers={"Origin": _ORIGIN, "X-CSRF-Token": csrf_token},
    )
    assert unknown.status_code == 404


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"category": "request", "message": "A sufficiently long message."}, "category"),
        ({"category": "other", "message": "too short"}, "message"),
        ({"category": "other", "message": "A sufficiently long message.", "contact_email": "invalid"}, "contact_email"),
        ({"category": "other", "message": "A sufficiently long message.", "page_path": "https://example.com"}, "page_path"),
    ],
)
def test_feedback_rejects_invalid_input(client, payload, field):
    response = client.post("/api/feedback", json=payload)

    assert response.status_code == 422
    assert any(error["loc"][-1] == field for error in response.json()["detail"])


def test_feedback_is_rate_limited_per_client(client, monkeypatch):
    monkeypatch.setattr(ratelimit, "_feedback_limiter", SlidingWindowRateLimiter(1, 60))
    payload = {"category": "other", "message": "A sufficiently long feedback message."}

    assert client.post("/api/feedback", json=payload).status_code == 201
    response = client.post("/api/feedback", json=payload)

    assert response.status_code == 429
    assert response.headers["Retry-After"]
