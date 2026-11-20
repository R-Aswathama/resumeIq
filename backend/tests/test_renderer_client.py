"""Safe internal renderer client behavior."""
from __future__ import annotations

import asyncio

import httpx
import pytest

from app.config import Settings, settings
from app.schemas.resume import ResumePresentation, StructuredResume
from app.services.renderer_client import RendererClientError, render_resume_pdf


def _document() -> StructuredResume:
    return StructuredResume.model_validate(
        {"contact": {"full_name": "Synthetic Candidate", "email": "synthetic@example.com"}}
    )


@pytest.mark.parametrize("template_version", ["standard-v1", "standard-v2"])
def test_renderer_client_returns_pdf_metadata(monkeypatch, template_version):
    monkeypatch.setattr(settings, "resume_renderer_url", "http://renderer.internal")

    async def handler(request: httpx.Request) -> httpx.Response:
        assert request.url == "http://renderer.internal/render"
        assert request.headers["x-request-id"] == "request-123"
        payload = __import__("json").loads(request.content)
        assert payload["template_version"] == template_version
        assert "truthfulness_confirmed" not in payload
        return httpx.Response(
            200,
            content=b"%PDF-test",
            headers={
                "Content-Type": "application/pdf",
                "X-Resume-Page-Count": "2",
                "X-Resume-Template-Version": template_version,
                "X-Resume-Warning": "two_pages",
            },
        )

    result = asyncio.run(
        render_resume_pdf(
            _document(),
            "request-123",
            template_version=template_version,
            transport=httpx.MockTransport(handler),
        )
    )

    assert result.content == b"%PDF-test"
    assert result.page_count == 2
    assert result.template_version == template_version
    assert result.warning == "two_pages"


@pytest.mark.parametrize(
    ("template_id", "template_version", "revision"),
    [
        ("professional", "standard-v2", None),
        ("compact", "compact-v1", None),
        ("student", "student-v1", None),
        ("professional", "professional-style-v1", "style-v1"),
        ("compact", "compact-style-v1", "style-v1"),
        ("student", "student-style-v1", "style-v1"),
        ("professional", "professional-style-v2", "style-v2"),
        ("compact", "compact-style-v2", "style-v2"),
        ("student", "student-style-v2", "style-v2"),
    ],
)
def test_renderer_client_forwards_and_verifies_presentation(
    monkeypatch,
    template_id,
    template_version,
    revision,
):
    monkeypatch.setattr(settings, "resume_renderer_url", "http://renderer.internal")
    presentation = ResumePresentation.model_validate(
        {
            "template_id": template_id,
            "style_options": {
                "style_revision": revision,
                "font_family": "source-sans",
                "accent_color": "navy",
            } if revision else {},
        }
    )

    async def handler(request: httpx.Request) -> httpx.Response:
        payload = __import__("json").loads(request.content)
        assert payload["presentation"] == presentation.model_dump(mode="json")
        return httpx.Response(
            200,
            content=b"%PDF-test",
            headers={
                "Content-Type": "application/pdf",
                "X-Resume-Page-Count": "1",
                "X-Resume-Template-Version": template_version,
                "X-Resume-Template-ID": template_id,
            },
        )

    result = asyncio.run(
        render_resume_pdf(
            _document(),
            "request-123",
            template_version=template_version,
            presentation=presentation,
            transport=httpx.MockTransport(handler),
        )
    )

    assert result.presentation == presentation


def test_renderer_client_rejects_template_mismatch(monkeypatch):
    monkeypatch.setattr(settings, "resume_renderer_url", "http://renderer.internal")

    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            content=b"%PDF-test",
            headers={
                "Content-Type": "application/pdf",
                "X-Resume-Page-Count": "1",
                "X-Resume-Template-Version": "standard-v1",
            },
        )

    with pytest.raises(RendererClientError, match="PDF generation failed"):
        asyncio.run(
            render_resume_pdf(
                _document(),
                "request-123",
                template_version="standard-v2",
                transport=httpx.MockTransport(handler),
            )
        )


def test_renderer_client_maps_safe_overflow_error(monkeypatch):
    monkeypatch.setattr(settings, "resume_renderer_url", "http://renderer.internal")

    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            422,
            json={
                "detail": {
                    "code": "too_many_pages",
                    "message": "compiler details must not be forwarded",
                }
            },
        )

    with pytest.raises(RendererClientError) as raised:
        asyncio.run(
            render_resume_pdf(
                _document(),
                "request-123",
                template_version="standard-v2",
                transport=httpx.MockTransport(handler),
            )
        )

    assert raised.value.code == "too_many_pages"
    assert raised.value.status_code == 422
    assert "compiler details" not in str(raised.value)


def test_renderer_client_rejects_non_pdf_response(monkeypatch):
    monkeypatch.setattr(settings, "resume_renderer_url", "http://renderer.internal")

    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="not a PDF", headers={"Content-Type": "text/plain"})

    with pytest.raises(RendererClientError, match="PDF generation failed"):
        asyncio.run(
            render_resume_pdf(
                _document(),
                "unsafe\nrequest-id",
                template_version="standard-v2",
                transport=httpx.MockTransport(handler),
            )
        )


def test_renderer_url_is_restricted_to_localhost_or_internal_container_apps():
    with pytest.raises(ValueError, match="localhost"):
        Settings(_env_file=None, environment="development", resume_renderer_url="http://169.254.169.254")

    with pytest.raises(ValueError, match="internal Azure Container Apps"):
        Settings(_env_file=None, environment="production", resume_renderer_url="https://example.com")

    configured = Settings(
        _env_file=None,
        environment="production",
        resume_renderer_url="https://resumeiq-renderer.internal.example.eastus.azurecontainerapps.io",
    )
    assert configured.resume_renderer_configured is True


def test_renderer_client_cache_stores_and_reuses_rendered_pdf():
    from app.services.renderer_client import (
        RenderedResumePdf,
        clear_client_pdf_cache,
        get_cached_rendered_pdf,
        store_cached_rendered_pdf,
    )

    clear_client_pdf_cache()
    doc = _document()
    assert get_cached_rendered_pdf(doc, "standard-v2", None) is None

    sample = RenderedResumePdf(content=b"%PDF-sample", page_count=1, template_version="standard-v2")
    store_cached_rendered_pdf(doc, "standard-v2", None, sample)

    hit = get_cached_rendered_pdf(doc, "standard-v2", None)
    assert hit is not None
    assert hit.content == b"%PDF-sample"
    clear_client_pdf_cache()


def test_renderer_client_cache_expires_after_ttl(monkeypatch):
    import time
    from app.services.renderer_client import (
        RenderedResumePdf,
        clear_client_pdf_cache,
        get_cached_rendered_pdf,
        store_cached_rendered_pdf,
    )

    clear_client_pdf_cache()
    doc = _document()
    sample = RenderedResumePdf(content=b"%PDF-sample", page_count=1, template_version="standard-v2")

    current_time = [1000.0]
    monkeypatch.setattr(time, "monotonic", lambda: current_time[0])

    store_cached_rendered_pdf(doc, "standard-v2", None, sample)
    assert get_cached_rendered_pdf(doc, "standard-v2", None) is not None

    # Advance beyond TTL (1800s)
    current_time[0] += 1801.0
    assert get_cached_rendered_pdf(doc, "standard-v2", None) is None
    clear_client_pdf_cache()


def test_renderer_client_computes_etag_deterministically():
    from app.services.renderer_client import compute_cache_key
    doc1 = _document()
    doc2 = _document()
    key1 = compute_cache_key(doc1, "standard-v2", None)
    key2 = compute_cache_key(doc2, "standard-v2", None)
    assert key1 == key2
    assert len(key1) == 64

    doc2.contact.full_name = "Modified Name"
    key3 = compute_cache_key(doc2, "standard-v2", None)
    assert key1 != key3


def test_render_resume_pdf_forwards_correlation_id_from_context_and_logs_error(monkeypatch, caplog):
    import asyncio
    import logging as _logging
    import httpx
    import pytest
    from app import observability
    from app.schemas import StructuredResume

    monkeypatch.setattr(settings, "resume_renderer_url", "http://renderer.internal")

    document = StructuredResume.model_validate({
        "schema_version": "1",
        "contact": {"full_name": "Alex Rivera", "links": []},
        "experience": [],
        "education": [],
        "skills": [],
        "projects": [],
    })
    captured_headers: list[tuple[str | None, str | None]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_headers.append(
            (request.headers.get("x-request-id"), request.headers.get("x-correlation-id"))
        )
        if len(captured_headers) == 1:
            return httpx.Response(
                200,
                content=b"%PDF-1.7",
                headers={
                    "Content-Type": "application/pdf",
                    "X-Resume-Page-Count": "1",
                    "X-Resume-Template-Version": "standard-v2",
                },
            )
        return httpx.Response(500, json={"detail": {"code": "render_error", "message": "boom"}})

    transport = httpx.MockTransport(handler)
    renderer_logger = _logging.getLogger("resumeiq.renderer_client")
    monkeypatch.setattr(renderer_logger, "disabled", False)
    monkeypatch.setattr(renderer_logger, "propagate", True)

    token = observability._correlation_id_var.set("flow-ctx-42")
    try:
        rendered = asyncio.run(
            render_resume_pdf(
                document,
                "req-pdf-1",
                template_version="standard-v2",
                transport=transport,
            )
        )
        assert rendered.page_count == 1
        assert captured_headers[0] == ("req-pdf-1", "flow-ctx-42")

        with caplog.at_level(_logging.WARNING, logger="resumeiq.renderer_client"):
            with pytest.raises(RendererClientError):
                asyncio.run(
                    render_resume_pdf(
                        document,
                        "req-pdf-2",
                        template_version="standard-v2",
                        transport=transport,
                    )
                )
        assert captured_headers[1] == ("req-pdf-2", "flow-ctx-42")
        assert "correlation_id=flow-ctx-42" in caplog.text
        assert "request_id=req-pdf-2" in caplog.text
    finally:
        observability._correlation_id_var.reset(token)
