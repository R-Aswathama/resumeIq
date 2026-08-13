"""Internal renderer HTTP boundary tests without invoking a local TeX engine."""
from __future__ import annotations

from fastapi.testclient import TestClient

from app.compiler import RenderedPdf, RendererError
from app.main import app
import app.main as renderer_main


client = TestClient(app)


def _payload() -> dict:
    return {
        "document": {
            "contact": {"full_name": "Jane Doe", "email": "jane@example.com"},
            "skills": [{"id": "skills-1", "label": "Languages", "skills": ["Python"]}],
        }
    }


def _flexible_payload() -> dict:
    payload = _payload()
    payload["document"].update(
        {
            "schema_version": "2",
            "custom_sections": [],
            "section_layout": [
                {"section_id": "summary", "section_type": "summary", "title": "Summary"},
                {"section_id": "education", "section_type": "education", "title": "Education"},
                {"section_id": "experience", "section_type": "experience", "title": "Experience"},
                {"section_id": "projects", "section_type": "projects", "title": "Projects"},
                {"section_id": "achievements", "section_type": "achievements", "title": "Achievements"},
                {"section_id": "skills", "section_type": "skills", "title": "Skills"},
            ],
        }
    )
    return payload


def test_health_contains_no_runtime_or_candidate_data():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "resumeiq-renderer",
        "template": "standard-v1",
    }


def test_render_returns_pdf_and_safe_metadata(monkeypatch):
    seen = {}

    def fake_render(document, template_version, presentation):
        seen["name"] = document.contact.full_name
        seen["template_version"] = template_version
        seen["presentation"] = presentation
        return RenderedPdf(content=b"%PDF-test", page_count=2, duration_ms=12)

    monkeypatch.setattr(
        renderer_main,
        "render_pdf",
        fake_render,
    )

    payload = _payload()
    payload["template_version"] = "standard-v2"
    response = client.post("/render", json=payload, headers={"X-Request-ID": "request-123"})

    assert response.status_code == 200
    assert seen == {
        "name": "Jane Doe",
        "template_version": "standard-v2",
        "presentation": None,
    }
    assert response.content == b"%PDF-test"
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-resume-page-count"] == "2"
    assert response.headers["x-resume-warning"] == "two_pages"
    assert response.headers["x-resume-template-version"] == "standard-v2"
    assert response.headers["x-request-id"] == "request-123"


def test_render_returns_validated_presentation_metadata(monkeypatch):
    monkeypatch.setattr(
        renderer_main,
        "render_pdf",
        lambda _document, _template_version, _presentation: RenderedPdf(
            content=b"%PDF-test", page_count=1, duration_ms=5
        ),
    )
    payload = _flexible_payload()
    payload.update(
        {
            "template_version": "standard-v2",
            "presentation": {"template_id": "professional"},
        }
    )

    response = client.post("/render", json=payload)

    assert response.status_code == 200
    assert response.headers["x-resume-template-id"] == "professional"


def test_render_maps_compiler_errors_without_compiler_output(monkeypatch):
    def fail(_document, _template_version, _presentation):
        raise RendererError("compile_failed", "The resume could not be rendered.", 422)

    monkeypatch.setattr(renderer_main, "render_pdf", fail)

    response = client.post("/render", json=_payload())

    assert response.status_code == 422
    assert response.json()["detail"] == {
        "code": "compile_failed",
        "message": "The resume could not be rendered.",
    }


def test_validation_response_does_not_echo_resume_content():
    response = client.post(
        "/render",
        json={"document": {"contact": {"full_name": "Sensitive Candidate"}, "latex_source": "secret"}},
    )

    assert response.status_code == 422
    body = response.text
    assert "Sensitive Candidate" not in body
    assert "secret" not in body
    assert response.json()["detail"]["code"] == "invalid_request"