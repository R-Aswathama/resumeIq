"""Unauthenticated resume creation, upload, and PDF rendering: never persisted."""
from __future__ import annotations

import logging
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
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session
from app.services.renderer_client import RenderedResumePdf
from app.services.ratelimit import SlidingWindowRateLimiter
import app.api.routes_resume as routes_resume
import app.services.ratelimit as ratelimit


@pytest.fixture
def session_factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'guest-resume-routes.db'}")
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
    monkeypatch.setattr(
        ratelimit,
        "_analyze_limiter",
        SlidingWindowRateLimiter(settings.rate_limit_max, settings.rate_limit_window_seconds),
    )
    monkeypatch.setattr(
        ratelimit,
        "_resume_render_limiter",
        SlidingWindowRateLimiter(
            settings.resume_render_rate_limit_max,
            settings.resume_render_rate_limit_window_seconds,
        ),
    )


def _guest_document(name: str = "Guest Candidate") -> dict:
    return {
        "schema_version": "2",
        "contact": {"full_name": name, "email": None, "phone": None, "location": None, "links": []},
        "summary": "Backend engineer.",
        "education": [],
        "experience": [],
        "projects": [],
        "achievements": [],
        "skills": [{"id": "skills-1", "label": "Languages", "skills": ["Python"]}],
        "custom_sections": [],
        "section_layout": [
            {"section_id": "summary", "section_type": "summary", "title": "Summary"},
            {"section_id": "experience", "section_type": "experience", "title": "Experience"},
            {"section_id": "projects", "section_type": "projects", "title": "Projects"},
            {"section_id": "education", "section_type": "education", "title": "Education"},
            {"section_id": "skills", "section_type": "skills", "title": "Skills"},
            {"section_id": "achievements", "section_type": "achievements", "title": "Achievements"},
        ],
    }


def test_guest_can_create_resume_from_scratch_without_persisting(client, session_factory):
    response = client.post("/api/guest-resumes", json={"full_name": "Guest Candidate"})
    assert response.status_code == 201, response.text
    body = response.json()
    assert "resume_id" not in body
    assert body["template_version"] == "standard-v2"
    assert body["document"]["contact"]["full_name"] == "Guest Candidate"

    with session_factory() as db:
        assert db.query(ResumeDocument).count() == 0
        assert db.query(Analysis).count() == 0


def test_guest_create_rejects_blank_name(client):
    response = client.post("/api/guest-resumes", json={"full_name": "   "})
    assert response.status_code == 422


def _sign_in(client: TestClient, session_factory, subject: str) -> dict[str, str]:
    with session_factory() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(issuer="https://issuer.example.test", subject=subject, email=f"{subject}@example.test"),
        )
        issued = issue_session(db, user.id)
        db.commit()
    client.cookies.set(settings.auth_session_cookie_name, issued.session_token)
    return {"Origin": "http://testserver", "X-CSRF-Token": issued.csrf_token}


def test_guest_import_requires_sign_in_and_does_not_call_llm(monkeypatch, client):
    from unittest.mock import Mock

    parser = Mock(side_effect=AssertionError("parser must not run for guests"))
    provider = Mock(side_effect=AssertionError("LLM must not run for guests"))
    monkeypatch.setattr(routes_resume, "extract_text", parser)
    monkeypatch.setattr(routes_resume, "get_provider", provider)
    files = {"resume": ("resume.txt", b"Guest Imported\nSoftware Engineer", "text/plain")}

    response = client.post("/api/guest-resumes/import", files=files)
    assert response.status_code == 401
    assert response.json()["detail"] == "Sign in is required."
    parser.assert_not_called()
    provider.assert_not_called()


def test_guest_import_rejects_missing_csrf_without_calling_llm(monkeypatch, client, session_factory):
    from unittest.mock import Mock

    _sign_in(client, session_factory, "guest-import-csrf")
    provider = Mock(side_effect=AssertionError("LLM must not run without valid CSRF"))
    monkeypatch.setattr(routes_resume, "get_provider", provider)
    files = {"resume": ("resume.txt", b"Guest Imported\nSoftware Engineer", "text/plain")}

    response = client.post("/api/guest-resumes/import", files=files, headers={"Origin": "http://testserver"})
    assert response.status_code == 403
    provider.assert_not_called()


def test_signed_in_can_import_via_guest_import_without_persisting(monkeypatch, client, session_factory):
    class SourceProvider:
        async def extract_resume_source(self, payload):
            assert "Guest Imported" in payload.resume_text
            assert payload.include_resume_editor is False
            return {
                "schema_version": "2",
                "contact": {
                    "full_name": "Guest Imported",
                    "email": None,
                    "phone": None,
                    "location": None,
                    "links": [],
                },
                "summary": None,
                "education": [],
                "experience": [],
                "projects": [],
                "achievements": [],
                "skills": [{"label": "Languages", "skills": ["Python"]}],
                "section_order": ["skills"],
            }

    headers = _sign_in(client, session_factory, "guest-import-authed")
    monkeypatch.setattr(routes_resume, "get_provider", lambda: SourceProvider())
    files = {"resume": ("resume.txt", b"Guest Imported\nSoftware Engineer", "text/plain")}

    response = client.post("/api/guest-resumes/import", files=files, headers=headers)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["document"]["contact"]["full_name"] == "Guest Imported"

    with session_factory() as db:
        assert db.query(ResumeDocument).count() == 0


def test_guest_import_rejects_empty_file(client, session_factory):
    headers = _sign_in(client, session_factory, "guest-import-empty")
    files = {"resume": ("resume.txt", b"", "text/plain")}
    response = client.post("/api/guest-resumes/import", files=files, headers=headers)
    assert response.status_code == 400


def test_guest_can_preview_and_download_pdf(monkeypatch, client):
    async def fake_render(document, request_id, *, template_version, presentation=None):
        assert document.contact.full_name == "Guest Candidate"
        assert template_version == "standard-v2"
        assert presentation is not None and presentation.template_id == "professional"
        return RenderedResumePdf(
            content=b"%PDF-guest",
            page_count=1,
            template_version="standard-v2",
            presentation=presentation,
            warning=None,
        )

    monkeypatch.setattr(routes_resume, "render_resume_pdf", fake_render)
    document = _guest_document()

    preview = client.post("/api/guest-resumes/preview", json={"document": document, "decisions": []})
    assert preview.status_code == 200, preview.text
    assert preview.content == b"%PDF-guest"
    assert preview.headers["x-resume-template-version"] == "standard-v2"
    assert preview.headers["x-resume-template-id"] == "professional"

    download = client.post(
        "/api/guest-resumes/pdf",
        json={"document": document, "decisions": [], "truthfulness_confirmed": True},
    )
    assert download.status_code == 200
    assert download.content == b"%PDF-guest"
    assert "Guest Candidate.pdf" in download.headers["content-disposition"]


def test_guest_render_rejects_tailoring_decisions(client):
    document = _guest_document()
    response = client.post(
        "/api/guest-resumes/pdf",
        json={
            "document": document,
            "decisions": [
                {"proposal_id": "proposal-1", "state": "applied"},
            ],
            "truthfulness_confirmed": True,
        },
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "invalid_proposal_decision"


def test_guest_render_rejects_non_default_template_when_gallery_is_off(monkeypatch, client):
    monkeypatch.setattr(settings, "resume_template_gallery_enabled", False)
    document = _guest_document()
    response = client.post(
        "/api/guest-resumes/preview",
        json={
            "document": document,
            "decisions": [],
            "presentation": {"template_id": "compact"},
        },
    )
    assert response.status_code == 404


def test_guest_download_requires_truthfulness_confirmation(client):
    document = _guest_document()
    response = client.post(
        "/api/guest-resumes/pdf",
        json={"document": document, "decisions": []},
    )
    assert response.status_code == 422


def test_guest_endpoints_are_hidden_when_rollout_flag_is_off(monkeypatch, client):
    monkeypatch.setattr(settings, "resume_editor_enabled", False)
    assert client.post("/api/guest-resumes", json={"full_name": "Guest"}).status_code == 404
    assert client.post(
        "/api/guest-resumes/preview", json={"document": _guest_document(), "decisions": []}
    ).status_code == 404


def test_guest_create_uses_v2_layout_and_default_presentation(client):
    response = client.post("/api/guest-resumes", json={"full_name": "Guest Candidate"})
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["document"]["schema_version"] == "2"
    assert body["presentation"] is not None
    assert body["presentation"]["template_id"] == "professional"


def test_guest_can_preview_compact_template_when_gallery_enabled(monkeypatch, client):
    monkeypatch.setattr(settings, "resume_template_gallery_enabled", True)

    async def fake_render(document, request_id, *, template_version, presentation=None):
        assert template_version == "compact-v1"
        assert presentation is not None and presentation.template_id == "compact"
        return RenderedResumePdf(
            content=b"%PDF-guest-flex",
            page_count=1,
            template_version=template_version,
            presentation=presentation,
            warning=None,
        )

    monkeypatch.setattr(routes_resume, "render_resume_pdf", fake_render)
    document = _guest_document()

    preview = client.post(
        "/api/guest-resumes/preview",
        json={"document": document, "decisions": [], "presentation": {"template_id": "compact"}},
    )
    assert preview.status_code == 200, preview.text
    assert preview.content == b"%PDF-guest-flex"


def _enable_analytics_logging(monkeypatch):
    analytics_logger = logging.getLogger("resumeiq.analytics")
    monkeypatch.setattr(analytics_logger, "disabled", False)
    monkeypatch.setattr(analytics_logger, "propagate", True)


def test_guest_scratch_creation_is_tracked_without_identifiers(monkeypatch, client, caplog):
    _enable_analytics_logging(monkeypatch)

    with caplog.at_level(logging.INFO, logger="resumeiq.analytics"):
        response = client.post("/api/guest-resumes", json={"full_name": "Guest Candidate"})

    assert response.status_code == 201, response.text
    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert "event=guest_resume_created method=scratch" in messages
    assert "Guest Candidate" not in messages


def test_guest_import_creation_is_tracked_without_identifiers(monkeypatch, client, session_factory, caplog):
    _enable_analytics_logging(monkeypatch)
    headers = _sign_in(client, session_factory, "guest-import-tracked")

    async def fake_extract(payload):
        return {
            "schema_version": "2",
            "contact": {"full_name": "Guest Imported", "email": None, "phone": None, "location": None, "links": []},
            "summary": None,
            "education": [],
            "experience": [],
            "projects": [],
            "achievements": [],
            "skills": [{"label": "Languages", "skills": ["Python"]}],
            "section_order": ["skills"],
        }

    class SourceProvider:
        async def extract_resume_source(self, payload):
            return await fake_extract(payload)

    monkeypatch.setattr(routes_resume, "get_provider", lambda: SourceProvider())
    files = {"resume": ("resume.txt", b"Guest Imported\nSoftware Engineer", "text/plain")}

    with caplog.at_level(logging.INFO, logger="resumeiq.analytics"):
        response = client.post("/api/guest-resumes/import", files=files, headers=headers)

    assert response.status_code == 201, response.text
    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert "event=guest_resume_created method=import" in messages


def test_guest_pdf_download_is_tracked_without_identifiers(monkeypatch, client, caplog):
    _enable_analytics_logging(monkeypatch)

    async def fake_render(document, request_id, *, template_version, presentation=None):
        return RenderedResumePdf(
            content=b"%PDF-guest",
            page_count=1,
            template_version="standard-v2",
            warning=None,
        )

    monkeypatch.setattr(routes_resume, "render_resume_pdf", fake_render)
    document = _guest_document()

    with caplog.at_level(logging.INFO, logger="resumeiq.analytics"):
        response = client.post(
            "/api/guest-resumes/pdf",
            json={"document": document, "decisions": [], "truthfulness_confirmed": True},
        )

    assert response.status_code == 200, response.text
    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert "event=guest_pdf_generated page_count=1" in messages
