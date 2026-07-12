"""Tests for observability middleware and the removed report-listing leak."""
from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app

Base.metadata.create_all(bind=engine)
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
