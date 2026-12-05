import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor
from threading import Event
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import HTTPException, UploadFile
from fastapi.testclient import TestClient
from starlette.requests import Request

from app.api import routes_analysis, routes_resume
from app.config import settings
from app.database import SessionLocal
from app.main import app
from app.services import resume_parser
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session


RESUME_TEXT = "Alex Student\nBuilt a course notes application with Python and SQL."
JOB_TEXT = "Backend internship building reliable web APIs with Python and SQL."


def analyze(upload, *, auth_context=None):
    ctx = auth_context if auth_context is not None else SimpleNamespace(user=SimpleNamespace(id="test-owner"))
    return asyncio.run(routes_analysis.analyze_resume(
        request=Request({"type": "http", "method": "POST", "path": "/api/analyze", "headers": []}),
        resume=upload,
        jd_text=JOB_TEXT,
        jd_url=None,
        company=None,
        role=None,
        candidate_name=None,
        auth_context=ctx,
        _rate_limited=None,
        db=Mock(),
    ))


def test_cancelled_input_keeps_worker_bound_and_skips_cancelled_queue_entry(monkeypatch):
    started, release = Event(), Event()
    skipped = Mock(return_value="cancelled")

    def slow_parse():
        started.set()
        assert release.wait(timeout=5)
        return RESUME_TEXT

    async def exercise():
        running = asyncio.create_task(routes_analysis._read_analysis_input(slow_parse))
        try:
            assert await asyncio.to_thread(started.wait, 5)
            running.cancel()
            with pytest.raises(asyncio.CancelledError):
                await running
            queued = asyncio.create_task(routes_analysis._read_analysis_input(skipped))
            await asyncio.sleep(0)  # Submit the read while the cancelled task's worker is occupied.
            queued.cancel()
            with pytest.raises(asyncio.CancelledError):
                await queued
        finally:
            release.set()
        assert await routes_analysis._read_analysis_input(lambda: JOB_TEXT) == JOB_TEXT
        skipped.assert_not_called()

    with ThreadPoolExecutor(max_workers=1) as workers:
        monkeypatch.setattr(routes_analysis, "_input_workers", workers)
        asyncio.run(exercise())


def test_invalid_csrf_is_rejected_before_upload_read_or_analysis(monkeypatch):
    upload = Mock(spec=UploadFile, filename="resume.txt")
    upload.read = AsyncMock(return_value=RESUME_TEXT.encode())
    parser = Mock(return_value=RESUME_TEXT)
    job_parser = Mock(return_value=JOB_TEXT)
    provider = AsyncMock(side_effect=RuntimeError("provider must not run"))
    monkeypatch.setattr(routes_analysis, "extract_text", parser)
    monkeypatch.setattr(routes_analysis, "get_jd_text", job_parser)
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", provider)
    monkeypatch.setattr(routes_analysis, "require_csrf", Mock(side_effect=HTTPException(403, "Invalid CSRF")))

    with pytest.raises(HTTPException) as caught:
        analyze(upload, auth_context=SimpleNamespace(user=SimpleNamespace(id="test-owner")))

    assert caught.value.status_code == 403
    upload.read.assert_not_awaited()
    parser.assert_not_called()
    job_parser.assert_not_called()
    provider.assert_not_awaited()


def test_oversized_upload_read_is_bounded_and_not_parsed(monkeypatch):
    monkeypatch.setattr(settings, "max_upload_mb", 1)
    monkeypatch.setattr(routes_analysis, "require_csrf", Mock())
    limit = 1024 * 1024
    upload = Mock(spec=UploadFile, filename="resume.txt")
    upload.read = AsyncMock(return_value=b"x" * (limit + 1))
    parser = Mock()
    provider = AsyncMock()
    monkeypatch.setattr(routes_analysis, "extract_text", parser)
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", provider)

    with pytest.raises(HTTPException) as caught:
        analyze(upload)

    assert caught.value.status_code == 413
    upload.read.assert_awaited_once_with(limit + 1)
    parser.assert_not_called()
    provider.assert_not_awaited()


def test_provider_error_does_not_expose_internal_details(monkeypatch, caplog):
    marker = "private-resume-and-provider-error-marker"
    monkeypatch.setattr(routes_analysis, "require_csrf", Mock())
    monkeypatch.setattr(routes_analysis, "get_user_vault", Mock(return_value=None))
    upload = Mock(spec=UploadFile, filename="resume.txt")
    upload.read = AsyncMock(return_value=RESUME_TEXT.encode())
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", AsyncMock(side_effect=RuntimeError(marker)))
    monkeypatch.setattr(routes_analysis.logger, "disabled", False)
    monkeypatch.setattr(routes_analysis.logger, "propagate", True)

    with caplog.at_level(logging.ERROR, logger=routes_analysis.logger.name):
        with pytest.raises(HTTPException) as caught:
            analyze(upload)

    assert caught.value.status_code == 502
    assert marker not in str(caught.value.detail)
    assert marker not in caplog.text
    assert "RuntimeError" in caplog.text


def test_provider_and_verification_timers_exclude_input_text(monkeypatch):
    from app.services import analysis_service

    phase_log = Mock()
    monkeypatch.setattr(analysis_service.logger, "info", phase_log)
    monkeypatch.setattr(analysis_service, "perf_counter", Mock(side_effect=[1.0, 1.25, 2.0, 2.125]))
    asyncio.run(analysis_service.run_analysis_artifacts(resume_text=RESUME_TEXT, jd_text=JOB_TEXT))
    assert [call.args[1:] for call in phase_log.call_args_list] == [
        ("provider", 250.0), ("verification", 125.0),
    ]


def test_quality_validation_error_keeps_report_without_logging_candidate_input(monkeypatch, caplog):
    from app.ai.mock import MockProvider, analyze as mock_analyze
    from app.ai.provider import AnalysisInput
    from app.services import analysis_service

    marker = "pii@example.test"
    raw = mock_analyze(AnalysisInput(resume_text=RESUME_TEXT, jd_text=JOB_TEXT))
    raw["summary"] = marker + " " + "Candidate-derived text. " * 100
    provider = MockProvider()
    monkeypatch.setattr(provider, "analyze", AsyncMock(return_value=raw))
    monkeypatch.setattr(analysis_service, "get_provider", lambda: provider)
    monkeypatch.setattr(analysis_service.logger, "disabled", False)
    monkeypatch.setattr(analysis_service.logger, "propagate", True)

    with caplog.at_level(logging.WARNING, logger=analysis_service.logger.name):
        artifacts = asyncio.run(analysis_service.run_analysis_artifacts(
            resume_text=RESUME_TEXT,
            jd_text=JOB_TEXT,
        ))

    assert artifacts.result.summary == raw["summary"]
    assert artifacts.result.suggestion_quality.status == "unverified"
    assert artifacts.result.suggestion_quality.evaluator == "unavailable"
    assert "ValidationError" in caplog.text
    assert marker not in caplog.text
    assert all(record.exc_info is None for record in caplog.records)


@pytest.mark.parametrize("csrf_header", [None, "incorrect-token"])
def test_http_analysis_rejects_invalid_csrf_without_expensive_work(monkeypatch, csrf_header):
    parser = Mock()
    job_parser = Mock()
    provider = AsyncMock()
    monkeypatch.setattr(routes_analysis, "extract_text", parser)
    monkeypatch.setattr(routes_analysis, "get_jd_text", job_parser)
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", provider)
    with SessionLocal() as db:
        user = get_or_create_user(db, HostedIdentity(issuer="https://issuer.example.test", subject="csrf-security-test"))
        issued = issue_session(db, user.id)
        db.commit()

    headers = {"Origin": "http://testserver"}
    if csrf_header is not None:
        headers["X-CSRF-Token"] = csrf_header
    with TestClient(app) as client:
        client.cookies.set(settings.auth_session_cookie_name, issued.session_token)
        response = client.post(
            "/api/analyze",
            files={"resume": ("resume.txt", RESUME_TEXT.encode(), "text/plain")},
            data={"jd_text": JOB_TEXT},
            headers=headers,
        )

    assert response.status_code == 403
    parser.assert_not_called()
    job_parser.assert_not_called()
    provider.assert_not_awaited()


def test_unsupported_file_error_does_not_echo_filename():
    marker = "private-filename-marker"
    with pytest.raises(resume_parser.UnsupportedResumeError) as caught:
        resume_parser.extract_text(f"resume.{marker}", b"unsupported")

    assert marker not in str(caught.value)


def test_http_analysis_rejects_unauthenticated_request_without_expensive_work(monkeypatch):
    parser = Mock()
    job_parser = Mock()
    provider = AsyncMock()
    monkeypatch.setattr(routes_analysis, "extract_text", parser)
    monkeypatch.setattr(routes_analysis, "get_jd_text", job_parser)
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", provider)

    with TestClient(app) as client:
        response = client.post(
            "/api/analyze",
            files={"resume": ("resume.txt", RESUME_TEXT.encode(), "text/plain")},
            data={"jd_text": JOB_TEXT},
        )

    assert response.status_code == 401
    parser.assert_not_called()
    job_parser.assert_not_called()
    provider.assert_not_awaited()


def test_exact_upload_limit_still_allows_signed_in_analysis(monkeypatch):
    from app.ai.mock import analyze as mock_analyze
    from app.ai.provider import AnalysisInput
    from app.schemas import AnalysisResult

    monkeypatch.setattr(settings, "max_upload_mb", 1)
    elapsed_event = Mock()
    monkeypatch.setattr(routes_analysis, "track_report_analyzed", elapsed_event)
    monkeypatch.setattr(routes_analysis, "perf_counter", Mock(side_effect=[1.0, 1.25, 1.5, 2.0]))
    result = AnalysisResult.model_validate(mock_analyze(AnalysisInput(resume_text=RESUME_TEXT, jd_text=JOB_TEXT)))
    provider = AsyncMock(return_value=SimpleNamespace(result=result, provider="mock"))
    parser = Mock(return_value=RESUME_TEXT)
    monkeypatch.setattr(routes_analysis, "extract_text", parser)
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", provider)
    with SessionLocal() as db:
        user = get_or_create_user(db, HostedIdentity(issuer="https://issuer.example.test", subject="exact-limit-user"))
        issued = issue_session(db, user.id)
        db.commit()

    with TestClient(app) as client:
        client.cookies.set(settings.auth_session_cookie_name, issued.session_token)
        response = client.post(
            "/api/analyze",
            files={"resume": ("resume.txt", b"x" * (1024 * 1024), "text/plain")},
            data={"jd_text": JOB_TEXT},
            headers={"Origin": "http://testserver", "X-CSRF-Token": issued.csrf_token},
        )

    assert response.status_code == 200
    assert response.json()["persisted"] is True
    assert elapsed_event.call_args.args[-1] == 1000
    assert len(parser.call_args.args[1]) == 1024 * 1024
    provider.assert_awaited_once()


def test_import_helper_rejects_large_upload_before_parser_or_provider(monkeypatch):
    monkeypatch.setattr(settings, "max_upload_mb", 1)
    limit = 1024 * 1024
    upload = Mock(spec=UploadFile, filename="resume.txt")
    upload.read = AsyncMock(return_value=b"x" * (limit + 1))
    parser = Mock()
    provider = Mock()
    monkeypatch.setattr(routes_resume, "extract_text", parser)
    monkeypatch.setattr(routes_resume, "get_provider", provider)

    with pytest.raises(HTTPException) as caught:
        asyncio.run(routes_resume._extract_uploaded_resume(upload))

    assert caught.value.status_code == 413
    upload.read.assert_awaited_once_with(limit + 1)
    parser.assert_not_called()
    provider.assert_not_called()


@pytest.mark.parametrize("filename", ["resume.pdf", "resume.docx"])
def test_malformed_document_is_rejected_before_ai(monkeypatch, filename):
    monkeypatch.setattr(routes_analysis, "require_csrf", Mock())
    upload = Mock(spec=UploadFile, filename=filename)
    upload.read = AsyncMock(return_value=b"This is not a valid document.")
    provider = AsyncMock()
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", provider)

    with pytest.raises(HTTPException) as caught:
        analyze(upload)

    assert caught.value.status_code == 400
    assert "Upload a valid, text-based" in caught.value.detail
    provider.assert_not_awaited()


def test_parser_error_does_not_expose_document_contents(monkeypatch):
    marker = "private-document-parser-message"
    monkeypatch.setattr(resume_parser, "_from_pdf", Mock(side_effect=ValueError(marker)))

    with pytest.raises(resume_parser.UnsupportedResumeError) as caught:
        resume_parser.extract_text("resume.pdf", b"invalid")

    assert marker not in str(caught.value)


@pytest.mark.parametrize(
    ("handler_name", "provider_name"),
    [
        ("get_standalone_resume_job_guidance", "run_analysis"),
        ("get_standalone_resume_review", "run_review"),
        ("generate_standalone_resume_cover_letter", "run_cover_letter"),
    ],
)
def test_account_ai_errors_do_not_log_private_content(monkeypatch, caplog, handler_name, provider_name):
    marker = "private-account-resume-error-marker"
    monkeypatch.setattr(routes_resume, "require_csrf", Mock())
    monkeypatch.setattr(routes_resume, "owned_resume_or_404", Mock())
    monkeypatch.setattr(routes_resume, "_resume_text_for_analysis", Mock(return_value=RESUME_TEXT))
    monkeypatch.setattr(routes_resume, provider_name, AsyncMock(side_effect=RuntimeError(marker)))
    monkeypatch.setattr(routes_resume.logger, "disabled", False)
    monkeypatch.setattr(routes_resume.logger, "propagate", True)
    arguments = {
        "resume_id": "test-resume",
        "payload": SimpleNamespace(
            document=SimpleNamespace(contact=SimpleNamespace(full_name="Test Student")),
            jd_text=JOB_TEXT,
            jd_url=None,
            tone="formal",
            length="medium",
        ),
        "request": Request({"type": "http", "method": "POST", "path": "/api/resumes/test-resume", "headers": []}),
        "_editor_enabled": None,
        "_rate_limited": None,
        "context": SimpleNamespace(user=SimpleNamespace(id="test-owner")),
        "db": Mock(),
    }
    if provider_name == "run_cover_letter":
        arguments["_cover_letter_enabled"] = None

    with caplog.at_level(logging.ERROR, logger=routes_resume.logger.name):
        with pytest.raises(HTTPException) as caught:
            asyncio.run(getattr(routes_resume, handler_name)(**arguments))

    assert caught.value.status_code == 502
    assert marker not in str(caught.value.detail)
    assert marker not in caplog.text
    assert "RuntimeError" in caplog.text