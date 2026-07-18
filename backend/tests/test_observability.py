"""Tests for observability middleware and the removed report-listing leak."""
import logging

from fastapi.testclient import TestClient

from app.main import app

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
