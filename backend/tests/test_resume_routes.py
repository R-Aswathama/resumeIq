"""Owner-only resume editor bootstrap and explicit save authorization."""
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
from app.models import Analysis, ResumeDocument
from app.schemas import AnalysisResult
from app.schemas.resume import StructuredResume
from app.services.analysis_service import AnalysisArtifacts
from app.services.renderer_client import RenderedResumePdf
from app.services.ratelimit import SlidingWindowRateLimiter
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session
import app.api.routes_resume as routes_resume
import app.services.ratelimit as ratelimit


@pytest.fixture
def session_factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'resume-routes.db'}")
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


@pytest.fixture(autouse=True)
def enable_resume_editor(monkeypatch):
    monkeypatch.setattr(settings, "resume_editor_enabled", True)


def _source_resume(name: str = "Resume Owner") -> dict:
    return {
        "contact": {"full_name": name, "email": "owner@example.test"},
        "experience": [
            {
                "id": "experience-1",
                "organization": "Example Corp",
                "title": "Software Engineer",
                "bullets": [
                    {
                        "id": "experience-1-bullet-1",
                        "text": "Built a private report workflow.",
                    }
                ],
            }
        ],
    }


def _create_owner_data(session_factory, subject: str, *, with_document: bool = True):
    with session_factory() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(issuer="https://issuer.example.test", subject=subject),
        )
        report = Analysis(
            id=f"report-{subject}"[:32],
            user_id=user.id,
            candidate_name="Resume Owner",
            result={"summary": "Private report"},
        )
        db.add(report)
        db.flush()
        if with_document:
            db.add(
                ResumeDocument(
                    id=f"resume-{subject}"[:32],
                    analysis_id=report.id,
                    user_id=user.id,
                    source_data=_source_resume(),
                    proposals=[
                        {
                            "id": "proposal-1",
                            "target": {
                                "section": "experience",
                                "entry_id": "experience-1",
                                "item_id": "experience-1-bullet-1",
                                "field_name": "text",
                            },
                            "operation": "replace",
                            "proposed_text": "Built an owner-scoped private report workflow.",
                            "original_text": "Built a private report workflow.",
                            "reason": "Clarifies the authorization boundary.",
                            "grounding": "source_grounded",
                            "source_reference": "Built a private report workflow.",
                        },
                        {
                            "id": "proposal-2",
                            "target": {
                                "section": "skills",
                                "field_name": "skills",
                            },
                            "operation": "add",
                            "proposed_text": "Kubernetes",
                            "reason": "The target role requests Kubernetes.",
                            "grounding": "requires_evidence",
                            "job_reference": "Kubernetes experience required.",
                        },
                    ],
                )
            )
        issued = issue_session(db, user.id)
        db.commit()
        return report.id, issued.session_token, issued.csrf_token


def _save_payload(*, version: int = 1, decisions: list[dict] | None = None) -> dict:
    document = _source_resume()
    document["summary"] = "Software engineer focused on secure cloud services."
    return {
        "document": document,
        "decisions": decisions or [],
        "base_version": version,
        "truthfulness_confirmed": True,
    }


def _csrf_headers(token: str) -> dict[str, str]:
    return {"Origin": "http://localhost:5173", "X-CSRF-Token": token}


def test_resume_editor_requires_sign_in(client, session_factory):
    report_id, _, _ = _create_owner_data(session_factory, "anonymous-check")

    response = client.get(f"/api/reports/{report_id}/resume")

    assert response.status_code == 401


def test_resume_editor_is_hidden_when_rollout_flag_is_off(monkeypatch, client, session_factory):
    report_id, owner_token, _ = _create_owner_data(session_factory, "disabled-check")
    client.cookies.set(settings.auth_session_cookie_name, owner_token)
    monkeypatch.setattr(settings, "resume_editor_enabled", False)

    response = client.get(f"/api/reports/{report_id}/resume")

    assert response.status_code == 404
    assert response.json()["detail"] == "Not found."


def test_owner_gets_private_resume_but_foreign_user_gets_404(client, session_factory):
    report_id, owner_token, _ = _create_owner_data(session_factory, "resume-owner")
    _, foreign_token, _ = _create_owner_data(session_factory, "resume-foreign")

    client.cookies.set(settings.auth_session_cookie_name, owner_token)
    owner_response = client.get(f"/api/reports/{report_id}/resume")
    client.cookies.set(settings.auth_session_cookie_name, foreign_token)
    foreign_response = client.get(f"/api/reports/{report_id}/resume")

    assert owner_response.status_code == 200
    assert owner_response.json()["status"] == "ready"
    assert owner_response.json()["source_data"]["contact"]["full_name"] == "Resume Owner"
    assert foreign_response.status_code == 404


def test_legacy_report_returns_source_required(client, session_factory):
    report_id, owner_token, _ = _create_owner_data(
        session_factory,
        "legacy-owner",
        with_document=False,
    )
    client.cookies.set(settings.auth_session_cookie_name, owner_token)

    response = client.get(f"/api/reports/{report_id}/resume")

    assert response.status_code == 200
    assert response.json() == {
        "status": "source_required",
        "report_id": report_id,
        "template_version": "standard-v1",
        "version": 1,
        "source_data": None,
        "document": None,
        "proposals": [],
        "decisions": [],
    }


def test_legacy_owner_can_upload_source_once(monkeypatch, client, session_factory):
    report_id, owner_token, csrf_token = _create_owner_data(
        session_factory,
        "legacy-upload-owner",
        with_document=False,
    )
    client.cookies.set(settings.auth_session_cookie_name, owner_token)

    async def fake_artifacts(**kwargs):
        assert "Alex Candidate" in kwargs["resume_text"]
        assert kwargs["include_resume_editor"] is True
        return AnalysisArtifacts(
            result=AnalysisResult.model_validate(
                {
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
                }
            ),
            provider="source-test",
            structured_resume=StructuredResume.model_validate(_source_resume("Alex Candidate")),
        )

    monkeypatch.setattr(routes_resume, "run_analysis_artifacts", fake_artifacts)
    headers = _csrf_headers(csrf_token)
    files = {
        "resume": (
            "resume.txt",
            b"Alex Candidate\nSoftware Engineer\nExperience: Built secure Python services and private report workflows.",
            "text/plain",
        )
    }

    created = client.post(
        f"/api/reports/{report_id}/resume/source",
        files=files,
        headers=headers,
    )
    duplicate = client.post(
        f"/api/reports/{report_id}/resume/source",
        files=files,
        headers=headers,
    )

    assert created.status_code == 200, created.text
    assert created.json()["status"] == "ready"
    assert created.json()["document"]["contact"]["full_name"] == "Alex Candidate"
    assert created.json()["proposals"] == []
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"]["code"] == "source_already_exists"


def test_legacy_source_upload_is_owner_only(client, session_factory):
    report_id, _, _ = _create_owner_data(session_factory, "legacy-private", with_document=False)
    _, foreign_token, foreign_csrf = _create_owner_data(session_factory, "legacy-foreign")
    client.cookies.set(settings.auth_session_cookie_name, foreign_token)

    response = client.post(
        f"/api/reports/{report_id}/resume/source",
        files={"resume": ("resume.txt", b"Foreign source", "text/plain")},
        headers=_csrf_headers(foreign_csrf),
    )

    assert response.status_code == 404


def test_explicit_save_requires_csrf_and_increments_version(client, session_factory):
    report_id, owner_token, csrf_token = _create_owner_data(session_factory, "save-owner")
    client.cookies.set(settings.auth_session_cookie_name, owner_token)

    rejected = client.put(f"/api/reports/{report_id}/resume", json=_save_payload())
    saved = client.put(
        f"/api/reports/{report_id}/resume",
        json=_save_payload(
            decisions=[{"proposal_id": "proposal-1", "state": "applied"}]
        ),
        headers=_csrf_headers(csrf_token),
    )

    assert rejected.status_code == 403
    assert saved.status_code == 200, saved.text
    assert saved.json()["version"] == 2
    assert saved.json()["document"]["summary"].startswith("Software engineer")
    assert saved.json()["decisions"] == [
        {
            "proposal_id": "proposal-1",
            "state": "applied",
            "edited_text": None,
            "evidence_note": None,
            "evidence_url": None,
        }
    ]


def test_stale_save_returns_409_without_overwriting(client, session_factory):
    report_id, owner_token, csrf_token = _create_owner_data(session_factory, "stale-owner")
    client.cookies.set(settings.auth_session_cookie_name, owner_token)
    headers = _csrf_headers(csrf_token)

    first = client.put(f"/api/reports/{report_id}/resume", json=_save_payload(), headers=headers)
    stale = client.put(f"/api/reports/{report_id}/resume", json=_save_payload(), headers=headers)

    assert first.status_code == 200
    assert stale.status_code == 409
    assert stale.json()["detail"]["code"] == "stale_resume_version"
    loaded = client.get(f"/api/reports/{report_id}/resume")
    assert loaded.json()["version"] == 2


def test_confirmation_required_proposal_needs_private_evidence_note(client, session_factory):
    report_id, owner_token, csrf_token = _create_owner_data(session_factory, "evidence-owner")
    client.cookies.set(settings.auth_session_cookie_name, owner_token)
    headers = _csrf_headers(csrf_token)

    blocked = client.put(
        f"/api/reports/{report_id}/resume",
        json=_save_payload(
            decisions=[{"proposal_id": "proposal-2", "state": "applied"}]
        ),
        headers=headers,
    )
    allowed = client.put(
        f"/api/reports/{report_id}/resume",
        json=_save_payload(
            decisions=[
                {
                    "proposal_id": "proposal-2",
                    "state": "applied",
                    "evidence_note": "I used Kubernetes to deploy my portfolio service.",
                }
            ]
        ),
        headers=headers,
    )

    assert blocked.status_code == 422
    assert blocked.json()["detail"]["code"] == "invalid_proposal_decision"
    assert allowed.status_code == 200, allowed.text


def test_preview_and_download_render_unsaved_document_without_saving(monkeypatch, client, session_factory):
    report_id, owner_token, csrf_token = _create_owner_data(session_factory, "render-owner")
    client.cookies.set(settings.auth_session_cookie_name, owner_token)

    async def fake_render(document, request_id):
        assert document.summary == "Software engineer focused on secure cloud services."
        assert request_id
        return RenderedResumePdf(content=b"%PDF-test", page_count=2, warning="two_pages")

    monkeypatch.setattr(routes_resume, "render_resume_pdf", fake_render)
    payload = {
        "document": _save_payload()["document"],
        "decisions": [],
    }
    headers = _csrf_headers(csrf_token)

    preview = client.post(
        f"/api/reports/{report_id}/resume/preview",
        json=payload,
        headers=headers,
    )
    download = client.post(
        f"/api/reports/{report_id}/resume/pdf",
        json={**payload, "truthfulness_confirmed": True},
        headers=headers,
    )

    assert preview.status_code == 200
    assert preview.content == b"%PDF-test"
    assert preview.headers["content-disposition"] == "inline"
    assert preview.headers["x-resume-page-count"] == "2"
    assert preview.headers["x-resume-warning"] == "two_pages"
    assert download.status_code == 200
    assert "Resume%20Owner.pdf" in download.headers["content-disposition"]
    with session_factory() as db:
        stored = db.query(ResumeDocument).filter(ResumeDocument.analysis_id == report_id).one()
        assert stored.saved_data is None
        assert stored.version == 1


def test_render_requires_evidence_for_confirmation_required_proposal(monkeypatch, client, session_factory):
    report_id, owner_token, csrf_token = _create_owner_data(session_factory, "render-evidence")
    client.cookies.set(settings.auth_session_cookie_name, owner_token)

    async def should_not_render(_document, _request_id):
        raise AssertionError("renderer should not receive unconfirmed claims")

    monkeypatch.setattr(routes_resume, "render_resume_pdf", should_not_render)
    payload = {
        "document": _save_payload()["document"],
        "decisions": [{"proposal_id": "proposal-2", "state": "applied"}],
    }

    response = client.post(
        f"/api/reports/{report_id}/resume/preview",
        json=payload,
        headers=_csrf_headers(csrf_token),
    )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "invalid_proposal_decision"


def test_resume_render_is_rate_limited_per_authenticated_user(monkeypatch, client, session_factory):
    report_id, owner_token, csrf_token = _create_owner_data(session_factory, "limited-render-owner")
    client.cookies.set(settings.auth_session_cookie_name, owner_token)
    monkeypatch.setattr(ratelimit, "_resume_render_limiter", SlidingWindowRateLimiter(1, 60))

    async def fake_render(_document, _request_id):
        return RenderedResumePdf(content=b"%PDF-test", page_count=1)

    monkeypatch.setattr(routes_resume, "render_resume_pdf", fake_render)
    payload = {"document": _save_payload()["document"], "decisions": []}
    headers = _csrf_headers(csrf_token)

    first = client.post(f"/api/reports/{report_id}/resume/preview", json=payload, headers=headers)
    limited = client.post(f"/api/reports/{report_id}/resume/preview", json=payload, headers=headers)

    assert first.status_code == 200
    assert limited.status_code == 429
    assert int(limited.headers["retry-after"]) >= 1