"""Correlation and request ID tracing tests for the LaTeX renderer service."""
from __future__ import annotations

import asyncio
import logging
import subprocess

import pytest
from fastapi.testclient import TestClient

from app import compiler, main
from app.compiler import RenderedPdf, RendererError
from app.schemas import StructuredResume
from app.tracing import (
    get_correlation_id,
    get_request_id,
    reset_trace_context,
    set_trace_context,
)

client = TestClient(main.app)


def _sample_payload() -> dict:
    return {
        "template_version": "standard-v2",
        "document": {
            "schema_version": "2",
            "contact": {"full_name": "Alex Rivera", "links": []},
            "experience": [],
            "education": [],
            "skills": [],
            "projects": [],
        },
    }


def _enable_renderer_logs(monkeypatch) -> None:
    for name in ("resumeiq.renderer", "resumeiq.renderer.compiler"):
        target = logging.getLogger(name)
        monkeypatch.setattr(target, "disabled", False)
        monkeypatch.setattr(target, "propagate", True)


def test_renderer_echoes_correlation_and_request_headers_and_enriches_logs(monkeypatch, caplog):
    _enable_renderer_logs(monkeypatch)
    compiler.clear_pdf_cache()
    fake_pdf = RenderedPdf(content=b"%PDF-1.7\n%%EOF", page_count=1, duration_ms=12)

    def fake_sync(*args, **kwargs):
        return fake_pdf

    async def fake_async(*args, **kwargs):
        return fake_pdf

    monkeypatch.setattr(main, "render_pdf", fake_sync, raising=False)
    monkeypatch.setattr(main, "render_pdf_async", fake_async, raising=False)

    with caplog.at_level(logging.INFO):
        resp = client.post(
            "/render",
            json=_sample_payload(),
            headers={"X-Correlation-ID": "flow-ren-1", "X-Request-ID": "req-ren-2"},
        )

    assert resp.status_code == 200, resp.text
    assert resp.headers.get("x-correlation-id") == "flow-ren-1"
    assert resp.headers.get("x-request-id") == "req-ren-2"
    messages = "\n".join(r.getMessage() for r in caplog.records if r.name.startswith("resumeiq.renderer"))
    assert "correlation_id=flow-ren-1" in messages
    assert "request_id=req-ren-2" in messages
    assert get_correlation_id() is None
    assert get_request_id() is None


def test_renderer_echoes_trace_headers_on_error_and_rejects_unsafe_ids(monkeypatch, caplog):
    _enable_renderer_logs(monkeypatch)
    compiler.clear_pdf_cache()

    def fail_sync(*args, **kwargs):
        raise RendererError("compile_failed", "The resume could not be rendered.", 422)

    async def fail_async(*args, **kwargs):
        raise RendererError("compile_failed", "The resume could not be rendered.", 422)

    monkeypatch.setattr(main, "render_pdf", fail_sync, raising=False)
    monkeypatch.setattr(main, "render_pdf_async", fail_async, raising=False)

    with caplog.at_level(logging.WARNING):
        resp = client.post(
            "/render",
            json=_sample_payload(),
            headers={"X-Correlation-ID": "flow-err-9", "X-Request-ID": "req-err-8"},
        )

    assert resp.status_code == 422
    assert resp.headers.get("x-correlation-id") == "flow-err-9"
    assert resp.headers.get("x-request-id") == "req-err-8"
    messages = "\n".join(r.getMessage() for r in caplog.records if r.name == "resumeiq.renderer")
    assert "correlation_id=flow-err-9" in messages
    assert "request_id=req-err-8" in messages

    unsafe_resp = client.get(
        "/health",
        headers={"X-Correlation-ID": "alice@example.com", "X-Request-ID": "bad header"},
    )
    assert unsafe_resp.status_code == 200
    assert unsafe_resp.headers.get("x-request-id") != "bad header"
    assert unsafe_resp.headers.get("x-correlation-id") == unsafe_resp.headers.get("x-request-id")


def test_tectonic_compilation_failures_log_correlation_and_request_ids(monkeypatch, caplog):
    _enable_renderer_logs(monkeypatch)
    compiler.clear_pdf_cache()
    document = StructuredResume.model_validate(_sample_payload()["document"])
    monkeypatch.setattr(
        compiler.subprocess,
        "run",
        lambda *args, **kwargs: subprocess.CompletedProcess(
            args=["tectonic"],
            returncode=1,
            stdout=b"stdout trace",
            stderr=b"! Undefined control sequence",
        ),
    )

    tokens = set_trace_context("flow-tec-1", "req-tec-2")
    try:
        with caplog.at_level(logging.ERROR, logger="resumeiq.renderer.compiler"):
            with pytest.raises(RendererError) as exc_info:
                compiler.render_pdf(document, template_version="standard-v2")
        assert exc_info.value.code == "compile_failed"
    finally:
        reset_trace_context(tokens)

    messages = "\n".join(r.getMessage() for r in caplog.records if r.name == "resumeiq.renderer.compiler")
    assert "correlation_id=flow-tec-1" in messages
    assert "request_id=req-tec-2" in messages
    assert "Undefined control sequence" not in messages


def test_tectonic_async_compilation_failures_log_correlation_and_request_ids(monkeypatch, caplog):
    _enable_renderer_logs(monkeypatch)
    compiler.clear_pdf_cache()
    document = StructuredResume.model_validate(_sample_payload()["document"])

    class FakeProc:
        returncode = 1

        async def communicate(self):
            return b"async out", b"! LaTeX Error"

    async def fake_exec(*args, **kwargs):
        return FakeProc()

    monkeypatch.setattr(compiler.asyncio, "create_subprocess_exec", fake_exec)

    tokens = set_trace_context("flow-async-1", "req-async-2")
    try:
        with caplog.at_level(logging.ERROR, logger="resumeiq.renderer.compiler"):
            with pytest.raises(RendererError) as exc_info:
                asyncio.run(compiler.render_pdf_async(document, template_version="standard-v2"))
        assert exc_info.value.code == "compile_failed"
    finally:
        reset_trace_context(tokens)

    messages = "\n".join(r.getMessage() for r in caplog.records if r.name == "resumeiq.renderer.compiler")
    assert "correlation_id=flow-async-1" in messages
    assert "request_id=req-async-2" in messages
    assert "LaTeX Error" not in messages
