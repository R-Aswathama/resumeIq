"""Unit tests for URL slug metadata extraction and graceful JD fallback handling (#95)."""
from __future__ import annotations

import httpx
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import jd_parser
from app.services.jd_parser import (
    JobDescriptionError,
    extract_metadata_from_job_url,
    parse_job_url,
)

client = TestClient(app)


@pytest.mark.parametrize(
    ("url", "expected_company", "expected_role", "expected_board"),
    [
        (
            "https://jobs.lever.co/stripe/software-engineer-infrastructure",
            "Stripe",
            "Software Engineer Infrastructure",
            "Lever",
        ),
        (
            "https://jobs.lever.co/airbnb/4f8e1a2b-3c4d-5e6f-7a8b-9c0d1e2f3a4b",
            "Airbnb",
            None,
            "Lever",
        ),
        (
            "https://boards.greenhouse.io/databricks/jobs/7123456",
            "Databricks",
            None,
            "Greenhouse",
        ),
        (
            "https://stripe.wd1.myworkdayjobs.com/en-US/External/job/San-Francisco/Staff-ML-Engineer_JR12345",
            "Stripe",
            "Staff ML Engineer",
            "Workday",
        ),
        (
            "https://www.linkedin.com/jobs/view/senior-backend-engineer-at-figma-3891234567/",
            "Figma",
            "Senior Backend Engineer",
            "LinkedIn",
        ),
        (
            "https://careers.openai.com/jobs/senior-sre-api-platform",
            "Openai",
            "Senior SRE API Platform",
            None,
        ),
        (
            "https://jobs.ashbyhq.com/linear/senior-ios-engineer",
            "Linear",
            "Senior iOS Engineer",
            "Ashby",
        ),
    ],
)
def test_extract_metadata_from_job_url(url, expected_company, expected_role, expected_board):
    company, role, board = extract_metadata_from_job_url(url)
    assert company == expected_company
    assert role == expected_role
    assert board == expected_board


def test_parse_job_url_attaches_fallback_metadata_on_login_wall(monkeypatch):
    login_html = b"""
    <html>
      <head><title>Sign In | Workday</title></head>
      <body><main><h1>Sign in</h1><input type="password" /></main></body>
    </html>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: login_html)

    url = "https://stripe.wd1.myworkdayjobs.com/en-US/External/job/Remote/Staff-Backend-Engineer_JR9981"
    with pytest.raises(JobDescriptionError) as caught:
        parse_job_url(url)

    err = caught.value
    assert err.requires_manual_text is True
    assert err.company == "Stripe"
    assert err.role == "Staff Backend Engineer"
    assert err.board == "Workday"
    headers = err.to_response_headers()
    assert headers is not None
    assert headers["X-JD-Fallback"] == "true"
    assert headers["X-JD-Company"] == "Stripe"
    assert headers["X-JD-Role"] == "Staff Backend Engineer"
    assert headers["X-JD-Board"] == "Workday"


def test_parse_job_url_attaches_fallback_metadata_on_http_403(monkeypatch):
    def fake_fetch(_url: str) -> bytes:
        raise JobDescriptionError(
            "Could not fetch the job link; paste the text instead.",
            requires_manual_text=True,
        )

    monkeypatch.setattr(jd_parser, "_fetch_bytes", fake_fetch)

    resp = client.post(
        "/api/jobs/parse-url",
        json={"url": "https://www.linkedin.com/jobs/view/backend-engineer-at-stripe-4012345678/"},
    )
    assert resp.status_code == 400
    assert "Could not fetch the job link" in resp.json()["detail"]
    assert resp.headers.get("X-JD-Fallback") == "true"
    assert resp.headers.get("X-JD-Company") == "Stripe"
    assert resp.headers.get("X-JD-Role") == "Backend Engineer"
    assert resp.headers.get("X-JD-Board") == "LinkedIn"


def test_parse_job_url_ssrf_block_does_not_emit_fallback_headers():
    resp = client.post("/api/jobs/parse-url", json={"url": "http://127.0.0.1:8000/jobs/123"})
    assert resp.status_code == 400
    assert resp.headers.get("X-JD-Fallback") is None


def test_parse_job_url_fills_missing_html_metadata_from_slug(monkeypatch):
    html = b"""
    <html><body><main>
      <p>We are seeking a distributed systems engineer to build reliable cloud infrastructure at scale.</p>
    </main></body></html>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    parsed = parse_job_url("https://jobs.lever.co/stripe/software-engineer-infrastructure")
    assert parsed.company == "Stripe"
    assert parsed.title == "Software Engineer Infrastructure"
    assert "distributed systems engineer" in parsed.description
