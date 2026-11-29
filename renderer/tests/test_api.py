"""Internal renderer HTTP boundary tests without invoking a local TeX engine."""
from __future__ import annotations

import asyncio
import logging

import httpx
from fastapi.testclient import TestClient
import pytest

from app.compiler import RenderedPdf, RendererError, clear_pdf_cache
from app.main import app
import app.main as renderer_main


client = TestClient(app)


@pytest.fixture(autouse=True)
def _reset_pdf_cache():
    clear_pdf_cache()
    yield
    clear_pdf_cache()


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
        "template": "standard-v2",
    }


def test_render_returns_pdf_and_safe_metadata(monkeypatch):
    seen = {}

    def fake_render(document, template_version, presentation):
        seen["name"] = document.contact.full_name
        seen["template_version"] = template_version
        seen["presentation"] = presentation.template_id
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
        "presentation": "professional",
    }
    assert response.content == b"%PDF-test"
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-resume-page-count"] == "2"
    assert response.headers["x-resume-warning"] == "two_pages"
    assert response.headers["x-resume-template-version"] == "standard-v2"
    assert response.headers["x-request-id"] == "request-123"


@pytest.mark.parametrize(
    ("template_id", "template_version", "style_options"),
    [
        ("professional", "standard-v2", {}),
        ("compact", "compact-v1", {}),
        ("student", "student-v1", {}),
        ("professional", "professional-style-v2", {"style_revision": "style-v2", "accent_color": "navy"}),
        ("compact", "compact-style-v2", {"style_revision": "style-v2", "contact_icons": False}),
        ("student", "student-style-v2", {"style_revision": "style-v2", "font_family": None}),
    ],
)
def test_render_returns_validated_presentation_metadata(
    monkeypatch,
    template_id,
    template_version,
    style_options,
):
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
            "template_version": template_version,
            "presentation": {"template_id": template_id, "style_options": style_options},
        }
    )

    response = client.post("/render", json=payload)

    assert response.status_code == 200
    assert response.headers["x-resume-template-id"] == template_id
    assert response.headers["x-resume-template-version"] == template_version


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


def test_render_reuses_cached_pdf_without_recompiling(monkeypatch):
    from app.compiler import clear_pdf_cache

    clear_pdf_cache()
    calls = []

    def mock_render(_document, _template_version, _presentation):
        calls.append(True)
        return RenderedPdf(content=b"%PDF-cached-test", page_count=1, duration_ms=10)

    monkeypatch.setattr(renderer_main, "render_pdf", mock_render)

    payload = _payload()
    res1 = client.post("/render", json=payload)
    assert res1.status_code == 200
    assert res1.content == b"%PDF-cached-test"
    assert len(calls) == 1

    # Second identical request hits cache and does not call mock_render
    res2 = client.post("/render", json=payload)
    assert res2.status_code == 200
    assert res2.content == b"%PDF-cached-test"
    assert "etag" in res2.headers
    assert len(calls) == 1

    # Third request with matching If-None-Match returns 304 Not Modified
    etag = res2.headers["etag"]
    res3 = client.post("/render", json=payload, headers={"If-None-Match": etag})
    assert res3.status_code == 304
    assert res3.content == b""
    assert res3.headers["etag"] == etag
    assert len(calls) == 1

    clear_pdf_cache()
def test_render_metrics_count_each_request_once_including_waiters(monkeypatch, caplog):
    async def run():
        entered, release = asyncio.Event(), asyncio.Event()
        calls = 0

        async def compile_fixture(*args):
            nonlocal calls
            calls += 1
            entered.set()
            await release.wait()
            return RenderedPdf(content=b"%PDF-fixture", page_count=1, duration_ms=1)

        queued = asyncio.Event()
        class ObservedSlot(asyncio.Semaphore):
            async def acquire(self):
                if self.locked():
                    queued.set()
                return await super().acquire()

        monkeypatch.setattr(renderer_main, "_compile_slot", ObservedSlot(1))
        monkeypatch.setattr(renderer_main, "render_pdf", compile_fixture)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as http:
            first = asyncio.create_task(http.post("/render", json=_payload()))
            await asyncio.wait_for(entered.wait(), 5)
            second = asyncio.create_task(http.post("/render", json=_payload()))
            try:
                await asyncio.wait_for(queued.wait(), 5)
            finally:
                release.set()
            a, b = await asyncio.gather(first, second)
            assert a.status_code == b.status_code == 200
            assert calls == 1
            headers = {"If-None-Match": a.headers["ETag"]}
            assert (await http.post("/render", json=_payload(), headers=headers)).status_code == 304
            assert (await http.post("/render", json={"document": "private marker"})).status_code == 422

    with caplog.at_level(logging.INFO, logger="resumeiq.renderer"):
        asyncio.run(run())
    events = [r.getMessage() for r in caplog.records if r.getMessage().startswith("pdf_render ")]
    assert len(events) == 4
    for expected in ["cache=miss status=200", "cache=hit_after_wait status=200",
                     "cache=hit status=304 queue_ms=none", "cache=unchecked status=422 queue_ms=none failure=invalid_request"]:
        assert any(expected in event for event in events)
    assert "private marker" not in caplog.text
