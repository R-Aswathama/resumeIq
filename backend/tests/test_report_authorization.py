"""Owner-scoped report behavior when private authentication enforcement is active."""
from __future__ import annotations

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401 - register all model metadata
from app.ai.mock import analyze as mock_analyze
from app.ai.provider import AnalysisInput, LLMProvider
from app.config import settings
from app.database import Base, get_db
from app.main import app
from app.models import Analysis, ResumeDocument
from app.services import analysis_service
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session


_RESUME = "Alex Candidate\nBackend Engineer\nSkills: Python, PostgreSQL, Docker, Azure."
_JD = "Backend Engineer. Requirements: Python, PostgreSQL, Docker, Azure, REST APIs."


class _PrivateOutputProvider(LLMProvider):
    name = "private-output-test"

    async def analyze(self, data: AnalysisInput) -> dict:
        result = mock_analyze(data)
        result["resume_editor"] = {
            "resume": {
                "contact": {"full_name": "Alex Candidate"},
                "skills": [
                    {
                        "label": "Skills",
                        "skills": ["Python", "PostgreSQL", "Docker", "Azure"],
                    }
                ],
            },
            "proposals": [
                {
                    "target": {
                        "section": "skills",
                        "entry_index": 0,
                        "field_name": "skills",
                    },
                    "operation": "add",
                    "proposed_text": "REST APIs",
                    "reason": "The role requires REST API experience.",
                    "grounding": "requires_evidence",
                    "job_reference": "Requirements: REST APIs.",
                }
            ],
        }
        return result

    async def extract_resume_source(self, data: AnalysisInput) -> dict:
        return {
            "schema_version": "2",
            "contact": {"full_name": "Alex Candidate"},
            "skills": [
                {
                    "label": "Skills",
                    "skills": ["Python", "PostgreSQL", "Docker", "Azure"],
                }
            ],
        }


@pytest.fixture
def session_factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'report-authorization.db'}")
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
            HostedIdentity(
                issuer="https://issuer.example.test",
                subject=subject,
                email=f"{subject}@example.test",
            ),
        )
        issued = issue_session(db, user.id)
        db.commit()
        return issued.session_token, issued.csrf_token


def _analyze(client: TestClient, csrf_token: str | None = None):
    headers = {"Origin": "http://localhost:5173", "X-CSRF-Token": csrf_token} if csrf_token else {}
    return client.post(
        "/api/analyze",
        files={"resume": ("resume.txt", _RESUME.encode(), "text/plain")},
        data={"jd_text": _JD},
        headers=headers,
    )


@pytest.mark.parametrize("enforcement_mode", ["disabled", "observe", "required"])
def test_unauthenticated_analysis_is_rejected_without_calling_llm(monkeypatch, client, session_factory, enforcement_mode):
    from unittest.mock import AsyncMock
    from app.api import routes_analysis

    monkeypatch.setattr(settings, "auth_enforcement_mode", enforcement_mode)
    provider = AsyncMock(side_effect=AssertionError("LLM must not run for guests"))
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", provider)

    response = _analyze(client)

    assert response.status_code == 401
    assert response.json()["detail"] == "Sign in is required."
    provider.assert_not_awaited()
    with session_factory() as db:
        assert db.query(Analysis).count() == 0


def test_signed_in_user_can_list_only_their_reports_during_observe_mode(monkeypatch, client, session_factory):
    monkeypatch.setattr(settings, "auth_enforcement_mode", "observe")
    session_token, csrf_token = _session_for(session_factory, "observe-subject")

    client.cookies.set(settings.auth_session_cookie_name, session_token)
    created = _analyze(client, csrf_token)
    assert created.status_code == 200, created.text

    history = client.get("/api/reports")
    assert history.status_code == 200
    assert [item["id"] for item in history.json()] == [created.json()["id"]]


def test_signed_in_analysis_persists_private_resume_without_exposing_it(monkeypatch, client, session_factory):
    monkeypatch.setattr(settings, "auth_enforcement_mode", "observe")
    monkeypatch.setattr(settings, "resume_editor_enabled", True)
    monkeypatch.setattr(analysis_service, "get_provider", lambda: _PrivateOutputProvider())
    from app.api import routes_resume
    monkeypatch.setattr(routes_resume, "get_provider", lambda: _PrivateOutputProvider())
    session_token, csrf_token = _session_for(session_factory, "private-resume-subject")

    client.cookies.set(settings.auth_session_cookie_name, session_token)
    created = _analyze(client, csrf_token)

    assert created.status_code == 200, created.text
    assert "resume_editor" not in created.json()
    assert "resume_editor" not in created.json()["result"]

    # Open resume editor to trigger on-demand extraction
    editor_resp = client.get(f"/api/reports/{created.json()['id']}/resume")
    assert editor_resp.status_code == 200
    assert editor_resp.json()["status"] == "ready"

    with session_factory() as db:
        document = db.query(ResumeDocument).filter(
            ResumeDocument.analysis_id == created.json()["id"]
        ).one()
        assert document.template_version == "standard-v2"
        assert document.source_data["contact"]["full_name"] == "Alex Candidate"



def test_signed_in_analysis_allows_forwarded_https_origin_for_test_app(monkeypatch, session_factory):
    monkeypatch.setattr(settings, "auth_enforcement_mode", "observe")
    session_token, csrf_token = _session_for(session_factory, "forwarded-origin-subject")

    def override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app, base_url="http://internal.resumeiq") as proxied_client:
            proxied_client.cookies.set(settings.auth_session_cookie_name, session_token)
            response = proxied_client.post(
                "/api/analyze",
                files={"resume": ("resume.txt", _RESUME.encode(), "text/plain")},
                data={"jd_text": _JD},
                headers={
                    "Host": "resumeiq-test-app.agreeablesky-ef13cc27.eastus.azurecontainerapps.io",
                    "Origin": "https://resumeiq-test-app.agreeablesky-ef13cc27.eastus.azurecontainerapps.io",
                    "X-Forwarded-Proto": "https",
                    "X-CSRF-Token": csrf_token,
                },
            )
    finally:
        app.dependency_overrides.pop(get_db, None)

    assert response.status_code == 200, response.text
    assert response.json()["persisted"] is True
    assert response.json()["id"] is not None


@pytest.mark.parametrize("evidence_enabled", [False, True])
def test_owned_report_stays_private_and_durable_during_observe_mode(monkeypatch, client, session_factory, evidence_enabled):
    monkeypatch.setattr(settings, "auth_enforcement_mode", "observe")
    monkeypatch.setattr(settings, "requirement_evidence_enabled", evidence_enabled)
    owner_token, owner_csrf_token = _session_for(session_factory, "observe-owner")
    other_token, _ = _session_for(session_factory, "observe-other")

    client.cookies.set(settings.auth_session_cookie_name, owner_token)
    created = _analyze(client, owner_csrf_token)
    assert created.status_code == 200, created.text
    report_id = created.json()["id"]

    loaded = client.get(f"/api/reports/{report_id}")
    assert loaded.status_code == 200
    assert loaded.json()["result"]["requirement_evidence"] == created.json()["result"]["requirement_evidence"]
    assert (loaded.json()["result"]["requirement_evidence"] is not None) == evidence_enabled

    client.cookies.set(settings.auth_session_cookie_name, other_token)
    assert client.get(f"/api/reports/{report_id}").status_code == 404

    client.cookies.clear()
    assert client.get(f"/api/reports/{report_id}").status_code == 404

    monkeypatch.setattr(settings, "report_ttl_hours", -1)
    client.cookies.set(settings.auth_session_cookie_name, owner_token)
    assert client.get(f"/api/reports/{report_id}").status_code == 200


def test_owner_can_access_and_list_but_other_user_cannot(monkeypatch, client, session_factory):
    monkeypatch.setattr(settings, "auth_enforcement_mode", "required")
    owner_token, owner_csrf_token = _session_for(session_factory, "owner-subject")
    other_token, _ = _session_for(session_factory, "other-subject")

    client.cookies.set(settings.auth_session_cookie_name, owner_token)
    created = _analyze(client, owner_csrf_token)
    assert created.status_code == 200, created.text
    report_id = created.json()["id"]

    owner_report = client.get(f"/api/reports/{report_id}")
    owner_history = client.get("/api/reports")
    assert owner_report.status_code == 200
    assert owner_report.json()["is_owner"] is True
    assert owner_history.status_code == 200
    assert [item["id"] for item in owner_history.json()] == [report_id]

    client.cookies.set(settings.auth_session_cookie_name, other_token)
    assert client.get(f"/api/reports/{report_id}").status_code == 404
    assert client.get("/api/reports").json() == []


def test_claim_transient_report_saves_report_for_authenticated_user(monkeypatch, client, session_factory):
    monkeypatch.setattr(settings, "auth_enforcement_mode", "required")
    guest_result = mock_analyze(AnalysisInput(resume_text=_RESUME, jd_text=_JD))

    # Try to claim while unauthenticated -> rejected
    client.cookies.clear()
    claim_resp = client.post("/api/reports/claim", json={"result": guest_result})
    assert claim_resp.status_code == 401

    # Authenticate user and claim transient report
    user_token, user_csrf = _session_for(session_factory, "claimer-subject")
    client.cookies.set(settings.auth_session_cookie_name, user_token)
    client.cookies.set(settings.auth_csrf_cookie_name, user_csrf)

    claim_resp = client.post(
        "/api/reports/claim",
        headers={"Origin": "http://localhost:5173", "x-csrf-token": user_csrf},
        json={
            "result": guest_result,
            "candidate_name": guest_result["candidate_name"],
            "target_company": guest_result["target_company"],
            "target_role": guest_result["target_role"],
        },
    )
    assert claim_resp.status_code == 201, claim_resp.text
    claimed = claim_resp.json()
    assert claimed["id"] is not None
    assert claimed["persisted"] is True
    assert claimed["is_owner"] is True

    # User can now see it in their owned reports
    owned_resp = client.get(f"/api/reports/{claimed['id']}")
    assert owned_resp.status_code == 200
    assert owned_resp.json()["is_owner"] is True
    history = client.get("/api/reports")
    assert any(r["id"] == claimed["id"] for r in history.json())


def test_generate_report_cover_letter_route(monkeypatch, client, session_factory):
    import uuid
    from app.config import settings
    from app.models import Analysis, ResumeDocument
    from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session

    monkeypatch.setattr(settings, "auth_enforcement_mode", "required")
    monkeypatch.setattr(settings, "cover_letter_enabled", True)

    session_token, csrf_token = _session_for(session_factory, "cover-letter-tester")

    with session_factory() as db:
        user = db.query(models.User).filter(models.User.email == "cover-letter-tester@example.test").one()
        report = Analysis(
            id=uuid.uuid4().hex,
            candidate_name="Jane Doe",
            target_role="Financial Analyst Intern",
            target_company="Microsoft",
            resume_filename="resume.pdf",
            overall_match=85,
            provider="mock",
            result={
                "candidate_name": "Jane Doe",
                "target_role": "Financial Analyst Intern",
                "target_company": "Microsoft",
                "overall_match": 85,
                "ats_score": 88,
                "strengths": ["Financial modeling", "Excel advanced formulas"],
                "bullet_improvements": [{"original": "Assisted with forecasting", "improved": "Built dynamic forecasting models"}],
                "missing_skills": ["PowerBI"],
                "missing_projects": [],
                "roadmap": [{"skill": "PowerBI", "match_gain": 5}],
                "resume_additions": ["Certified Financial Analyst Candidate"],
                "interview_questions": [],
                "interview_risk": "low",
                "referral_ready": True,
            },
            user_id=user.id,
        )
        user_id = user.id
        db.add(report)
        db.commit()
        report_id = report.id

    client.cookies.set(settings.auth_session_cookie_name, session_token)
    client.cookies.set(settings.auth_csrf_cookie_name, csrf_token)

    # 1. Report without ResumeDocument (e.g. claimed from guest review or analyzed without editor)
    resp = client.post(
        f"/api/reports/{report_id}/cover-letter",
        headers={"Origin": "http://localhost:5173", "x-csrf-token": csrf_token},
        json={
            "jd_text": "We are seeking a Financial Analyst Intern with modeling skills at Microsoft. Minimum requirements: financial modeling and Excel.",
            "tone": "formal",
            "length": "medium",
        },
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert "body" in data
    assert len(data["body"]) > 50
    assert "Jane Doe" in data["body"]
    assert "Microsoft" in data["body"]

    # 2. Report with linked ResumeDocument updates the document
    with session_factory() as db:
        resume_doc = ResumeDocument(
            id=uuid.uuid4().hex,
            analysis_id=report_id,
            user_id=user_id,
            source_data={"contact": {"full_name": "Jane Doe"}},
            saved_data={"contact": {"full_name": "Jane Doe"}},
            template_version="standard-v2",
        )
        db.add(resume_doc)
        db.commit()
        resume_doc_id = resume_doc.id

    resp2 = client.post(
        f"/api/reports/{report_id}/cover-letter",
        headers={"Origin": "http://localhost:5173", "x-csrf-token": csrf_token},
        json={
            "jd_text": "We are seeking a Financial Analyst Intern with modeling skills at Microsoft. Minimum requirements: financial modeling and Excel.",
            "tone": "conversational",
            "length": "short",
        },
    )
    assert resp2.status_code == 200
    with session_factory() as db:
        doc = db.query(ResumeDocument).filter(ResumeDocument.id == resume_doc_id).one()
        assert doc.cover_letter == resp2.json()["body"]


def test_claim_report_with_structured_resume_creates_resume_document(monkeypatch, client, session_factory):
    from app.config import settings
    monkeypatch.setattr(settings, "auth_enforcement_mode", "required")
    monkeypatch.setattr(settings, "resume_editor_enabled", True)

    guest_result = mock_analyze(AnalysisInput(resume_text=_RESUME, jd_text=_JD))

    session_token, csrf_token = _session_for(session_factory, "claim-structured-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)
    client.cookies.set(settings.auth_csrf_cookie_name, csrf_token)

    structured_resume = {
        "contact": {"full_name": "Tushar Soni", "email": "tushar@example.com", "links": []},
        "experience": [
            {
                "id": "exp-1",
                "organization": "Acme",
                "title": "Software Engineer",
                "bullets": [{"id": "exp-1-b1", "text": "Built features."}],
            }
        ],
        "skills": [{"id": "sk-1", "label": "Skills", "skills": ["Python"]}],
    }

    claim_resp = client.post(
        "/api/reports/claim",
        headers={"Origin": "http://localhost:5173", "x-csrf-token": csrf_token},
        json={
            "result": guest_result,
            "candidate_name": guest_result["candidate_name"],
            "target_company": guest_result["target_company"],
            "target_role": guest_result["target_role"],
            "structured_resume": structured_resume,
            "proposals": [],
        },
    )
    assert claim_resp.status_code == 201, claim_resp.text
    report_id = claim_resp.json()["id"]

    # When opening resume editor for this report, it should be ready with the prefilled resume!
    editor_resp = client.get(f"/api/reports/{report_id}/resume")
    assert editor_resp.status_code == 200
    editor_data = editor_resp.json()
    assert editor_data["status"] == "ready"
    assert editor_data["document"]["contact"]["full_name"] == "Tushar Soni"


def test_link_saved_resume_to_report(monkeypatch, client, session_factory):
    import uuid
    from app.config import settings
    from app.models import Analysis, ResumeDocument

    monkeypatch.setattr(settings, "auth_enforcement_mode", "required")
    monkeypatch.setattr(settings, "resume_editor_enabled", True)

    session_token, csrf_token = _session_for(session_factory, "link-saved-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)
    client.cookies.set(settings.auth_csrf_cookie_name, csrf_token)

    with session_factory() as db:
        user = db.query(models.User).filter(models.User.email == "link-saved-user@example.test").one()
        report = Analysis(
            id=uuid.uuid4().hex,
            candidate_name="Tushar Soni",
            target_role="Financial Analyst Intern",
            target_company="Microsoft",
            resume_filename="resume.pdf",
            overall_match=85,
            provider="mock",
            result={"candidate_name": "Tushar Soni", "overall_match": 85, "ats_score": 80, "strengths": [], "bullet_improvements": [], "missing_skills": [], "missing_projects": [], "roadmap": [], "resume_additions": [], "interview_questions": [], "interview_risk": "low", "referral_ready": True},
            user_id=user.id,
        )
        saved_resume = ResumeDocument(
            id=uuid.uuid4().hex,
            analysis_id=None,
            user_id=user.id,
            source_data={"contact": {"full_name": "Tushar Soni (Saved)"}},
            saved_data={"contact": {"full_name": "Tushar Soni (Saved)"}},
            template_version="standard-v2",
        )
        db.add_all([report, saved_resume])
        db.commit()
        report_id = report.id
        saved_resume_id = saved_resume.id

    # Report has no document initially -> source_required
    initial_resp = client.get(f"/api/reports/{report_id}/resume")
    assert initial_resp.status_code == 200
    assert initial_resp.json()["status"] == "source_required"

    # Link existing saved resume to report
    link_resp = client.post(
        f"/api/reports/{report_id}/resume/from-saved",
        headers={"Origin": "http://localhost:5173", "x-csrf-token": csrf_token},
        json={"resume_id": saved_resume_id},
    )
    assert link_resp.status_code == 200
    data = link_resp.json()
    assert data["status"] == "ready"
    assert data["document"]["contact"]["full_name"] == "Tushar Soni (Saved)"


def test_get_report_returns_structured_resume_for_owner(monkeypatch, client, session_factory):
    from app.config import settings
    from app.api import routes_resume

    monkeypatch.setattr(settings, "auth_enforcement_mode", "required")
    monkeypatch.setattr(settings, "resume_editor_enabled", True)
    monkeypatch.setattr(analysis_service, "get_provider", lambda: _PrivateOutputProvider())
    monkeypatch.setattr(routes_resume, "get_provider", lambda: _PrivateOutputProvider())

    session_token, csrf_token = _session_for(session_factory, "owner-structured-resume-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)
    client.cookies.set(settings.auth_csrf_cookie_name, csrf_token)

    resp = _analyze(client, csrf_token)
    assert resp.status_code == 200
    report_id = resp.json()["id"]

    # Before opening editor, structured_resume is not yet extracted
    pre_resp = client.get(f"/api/reports/{report_id}")
    assert pre_resp.json()["structured_resume"] is None

    # Open editor to trigger on-demand extraction
    editor_resp = client.get(f"/api/reports/{report_id}/resume")
    assert editor_resp.status_code == 200
    assert editor_resp.json()["status"] == "ready"

    # Now get_report returns the extracted structured resume for the owner
    get_resp = client.get(f"/api/reports/{report_id}")
    assert get_resp.status_code == 200
    data = get_resp.json()
    assert data["is_owner"] is True
    assert data["structured_resume"] is not None
    assert data["structured_resume"]["contact"]["full_name"] == "Alex Candidate"

def test_review_events_require_report_ownership_and_a_known_action(client, session_factory, monkeypatch):
    from app.api import routes_reports

    events = []
    monkeypatch.setattr(routes_reports, "track_report_review_event", lambda *args: events.append(args))
    token, csrf = _session_for(session_factory, "review-owner")
    client.cookies.set(settings.auth_session_cookie_name, token)
    report_id = _analyze(client, csrf).json()["id"]
    path = f"/api/reports/{report_id}/review-events"
    headers = {"Origin": "http://localhost:5173", "X-CSRF-Token": csrf}
    assert client.post(path, json={"event": "first_review"}).status_code == 403
    assert client.post(path, json={"event": "arbitrary text"}, headers=headers).status_code == 422
    for event in ("first_review", "accepted_edit", "pdf_export", "docx_export"):
        assert client.post(path, json={"event": event}, headers=headers).status_code == 204
    other, other_csrf = _session_for(session_factory, "review-other")
    client.cookies.set(settings.auth_session_cookie_name, other)
    headers["X-CSRF-Token"] = other_csrf
    assert client.post(path, json={"event": "first_review"}, headers=headers).status_code == 404
    assert events == [(report_id, event) for event in ("first_review", "accepted_edit", "pdf_export", "docx_export")]
