"""Tests for observability middleware and the removed report-listing leak."""
import logging

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import app
from app.observability import RequestContextMiddleware

client = TestClient(app)


def test_request_id_header_is_added():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.headers.get("x-request-id")


def test_request_id_is_echoed_when_supplied():
    resp = client.get("/api/health", headers={"X-Request-ID": "abc123"})
    assert resp.headers.get("x-request-id") == "abc123"


def test_report_listing_is_gone_no_pii_leak():
    # The unauthenticated listing that exposed every candidate's name/company must be removed.
    resp = client.get("/api/reports")
    assert resp.status_code == 404


def test_auth_callback_query_secrets_do_not_enter_request_logs(caplog):
    code = "sensitive-authorization-code"
    state = "sensitive-oauth-state"

    with caplog.at_level(logging.INFO, logger="resumeiq.request"):
        response = client.get(f"/api/auth/callback?code={code}&state={state}", follow_redirects=False)

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert code not in messages
    assert state not in messages


def test_share_tokens_and_private_ids_do_not_enter_request_logs(caplog, monkeypatch):
    share_token = "sensitive-share-token"
    report_id = "private-report-id"
    request_logger = logging.getLogger("resumeiq.request")
    monkeypatch.setattr(request_logger, "disabled", False)
    monkeypatch.setattr(request_logger, "propagate", True)

    with caplog.at_level(logging.INFO, logger="resumeiq.request"):
        client.get(f"/api/share/{share_token}")
        client.get(f"/api/showcase/{share_token}")
        client.get(f"/api/reports/{report_id}")

    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert share_token not in messages
    assert report_id not in messages
    assert "path=/api/share/:token" in messages
    assert "path=/api/showcase/:token" in messages
    assert "path=/api/reports/:report_id" in messages


def test_validation_errors_omit_request_values_and_context():
    marker = "private-candidate-input-marker"
    response = client.post("/api/feedback", json={"category": marker, "message": marker})

    assert response.status_code == 422
    assert marker not in response.text
    assert all(set(error) == {"loc", "type", "msg"} for error in response.json()["detail"])


def test_unexpected_errors_are_private_in_response_and_logs(caplog, monkeypatch):
    marker = "private-database-and-resume-error-marker"
    test_app = FastAPI()
    test_app.add_middleware(RequestContextMiddleware)

    @test_app.get("/failure")
    async def fail():
        raise RuntimeError(marker)

    request_logger = logging.getLogger("resumeiq.request")
    monkeypatch.setattr(request_logger, "disabled", False)
    monkeypatch.setattr(request_logger, "propagate", True)
    with caplog.at_level(logging.ERROR, logger=request_logger.name):
        with TestClient(test_app) as test_client:
            response = test_client.get("/failure")

    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error."}
    assert response.headers["x-request-id"]
    assert marker not in caplog.text
    assert "category=RuntimeError" in caplog.text


def test_correlation_id_defaults_to_request_id_and_echoes_on_response():
    resp = client.get("/api/health", headers={"X-Request-ID": "req-abc-123"})
    assert resp.status_code == 200
    assert resp.headers.get("x-request-id") == "req-abc-123"
    assert resp.headers.get("x-correlation-id") == "req-abc-123"


def test_correlation_and_session_id_propagate_into_resumeiq_logs(caplog, monkeypatch):
    import logging as _logging
    from app import observability
    from app.config import settings

    monkeypatch.setattr(settings, "resume_editor_enabled", True)
    analytics_logger = _logging.getLogger("resumeiq.analytics")
    request_logger = _logging.getLogger("resumeiq.request")
    monkeypatch.setattr(analytics_logger, "disabled", False)
    monkeypatch.setattr(analytics_logger, "propagate", True)
    monkeypatch.setattr(request_logger, "disabled", False)
    monkeypatch.setattr(request_logger, "propagate", True)

    with caplog.at_level(_logging.INFO):
        resp = client.post(
            "/api/guest-resumes",
            json={"full_name": "Guest Trace"},
            headers={
                "X-Correlation-ID": "flow-xyz-1",
                "X-Request-ID": "req-xyz-2",
                "X-Session-ID": "tab-sess-3",
            },
        )

    assert resp.status_code == 201, resp.text
    assert resp.headers.get("x-correlation-id") == "flow-xyz-1"
    assert resp.headers.get("x-request-id") == "req-xyz-2"

    analytics_msgs = [
        r.getMessage() for r in caplog.records if r.name == "resumeiq.analytics"
    ]
    request_msgs = [
        r.getMessage() for r in caplog.records if r.name == "resumeiq.request"
    ]
    assert analytics_msgs, "Expected analytics log record"
    assert request_msgs, "Expected request log record"
    assert "correlation_id=flow-xyz-1" in analytics_msgs[-1]
    assert "request_id=req-xyz-2" in analytics_msgs[-1]
    assert "session_id=tab-sess-3" in analytics_msgs[-1]
    assert "correlation_id=flow-xyz-1" in request_msgs[-1]
    assert "request_id=req-xyz-2" in request_msgs[-1]
    assert "session_id=tab-sess-3" in request_msgs[-1]
    assert "Guest Trace" not in caplog.text

    assert observability.get_correlation_id() is None
    assert observability.get_request_id() is None
    assert observability.get_session_id() is None


def test_unsafe_trace_headers_are_rejected(caplog, monkeypatch):
    import logging as _logging

    request_logger = _logging.getLogger("resumeiq.request")
    monkeypatch.setattr(request_logger, "disabled", False)
    monkeypatch.setattr(request_logger, "propagate", True)

    with caplog.at_level(_logging.INFO):
        resp = client.get(
            "/api/health",
            headers={
                "X-Correlation-ID": "alice@example.com",
                "X-Request-ID": "bad header value",
                "X-Session-ID": "sess@example.com",
            },
        )

    assert resp.status_code == 200
    assert resp.headers.get("x-request-id")
    assert resp.headers.get("x-request-id") != "bad header value"
    assert resp.headers.get("x-correlation-id") == resp.headers.get("x-request-id")
    assert "alice@example.com" not in caplog.text
    assert "sess@example.com" not in caplog.text
    assert "bad header value" not in caplog.text
    assert "session_id=" not in caplog.text


def test_cors_exposes_trace_headers():
    resp = client.get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert resp.status_code == 200
    exposed = resp.headers.get("access-control-expose-headers", "").lower()
    assert "x-correlation-id" in exposed
    assert "x-request-id" in exposed
