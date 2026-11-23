"""Smoke tests for the ResumeIQ backend using the heuristic (mock) analyzer."""
import json
import logging
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient

from app.api import routes_analysis
from app.config import settings
from app.database import SessionLocal
from app.main import app
from app.services import jd_parser
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session

client = TestClient(app)

SAMPLE_RESUME = """Jane Doe
Senior Software Engineer

Experience
- Built and scaled REST APIs in C# and .NET on Azure serving 2M requests/day
- Designed a microservices platform using Docker and reduced deploy time by 40%
- Led migration of SQL Server workloads; 8 years experience

Skills: C#, Azure, Docker, SQL, REST APIs, CI/CD

Education
B.S. Computer Science
"""

JD = """We are hiring a Senior SDE. Requirements: strong experience with Azure,
distributed systems, Kubernetes, C#, microservices, CI/CD, and Azure Service Bus.
You will design scalable services and mentor engineers."""


def _sign_in_smoke_user(test_client: TestClient, subject: str = "smoke-user") -> dict[str, str]:
    with SessionLocal() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(
                issuer="https://issuer.example.test",
                subject=subject,
                email=f"{subject}@example.test",
            ),
        )
        issued = issue_session(db, user.id)
        db.commit()
    test_client.cookies.set(settings.auth_session_cookie_name, issued.session_token)
    return {"Origin": "http://testserver", "X-CSRF-Token": issued.csrf_token}


def test_health():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_companies():
    resp = client.get("/api/companies")
    assert resp.status_code == 200
    names = [c["name"] for c in resp.json()]
    assert "Microsoft" in names


def test_analyze_requires_sign_in(monkeypatch):
    provider = AsyncMock(side_effect=AssertionError("provider must not run for guests"))
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", provider)
    with TestClient(app) as guest_client:
        files = {"resume": ("resume.txt", SAMPLE_RESUME.encode(), "text/plain")}
        resp = guest_client.post("/api/analyze", files=files, data={"jd_text": JD})
    assert resp.status_code == 401
    assert resp.json()["detail"] == "Sign in is required."
    provider.assert_not_awaited()


def test_analyze_and_fetch_report():
    with TestClient(app) as authed_client:
        headers = _sign_in_smoke_user(authed_client, "smoke-analyze-user")
        files = {"resume": ("resume.txt", SAMPLE_RESUME.encode(), "text/plain")}
        data = {"jd_text": JD, "company": "Microsoft", "role": "SDE II", "candidate_name": "Jane Doe"}

        resp = authed_client.post("/api/analyze", files=files, data=data, headers=headers)
        assert resp.status_code == 200, resp.text

        body = resp.json()
        result = body["result"]

        assert 0 <= result["overall_match"] <= 100
        assert "Azure" in result["strengths"]
        assert "Kubernetes" in result["missing_skills"]
        assert result["company_scoring"]["company"] == "Microsoft"
        assert len(result["interview_questions"]) > 0
        assert len(result["roadmap"]) > 0
        # End-to-end: upload + JD -> generation -> deterministic validation ->
        # provider evaluation -> candidate-facing verified/needs-review output.
        assert result["suggestion_quality"]["evaluated_count"] > 0
        assert result["suggestion_quality"]["status"] in {"verified", "partially_verified", "unverified"}
        assert any(
            item["verification_status"] in {"verified", "needs_review", "unverified"}
            for item in result["evaluated_suggestions"]
        )
        assert body["id"] is not None
        assert body["persisted"] is True
        assert body["is_owner"] is True

        fetched = authed_client.get(f"/api/reports/{body['id']}")
        assert fetched.status_code == 200
        assert fetched.json()["id"] == body["id"]


def test_analyze_requires_job_description():
    with TestClient(app) as authed_client:
        headers = _sign_in_smoke_user(authed_client, "smoke-missing-jd-user")
        files = {"resume": ("resume.txt", SAMPLE_RESUME.encode(), "text/plain")}
        resp = authed_client.post("/api/analyze", files=files, data={}, headers=headers)
        assert resp.status_code == 400


def test_analyze_accepts_a_client_rendered_job_link(monkeypatch):
    posting = json.dumps({
        "@type": "JobPosting",
        "title": "Senior Software Engineer",
        "description": JD,
    })
    page = f'<script type="application/ld+json">{posting}</script><div id="app"></div>'.encode()
    fetched_urls = []

    def fetch_page(url):
        fetched_urls.append(url)
        return page

    monkeypatch.setattr(jd_parser, "_fetch_bytes", fetch_page)
    url = "https://careers.example.com/jobs/1"
    with TestClient(app) as authed_client:
        headers = _sign_in_smoke_user(authed_client, "smoke-jd-url-user")
        resp = authed_client.post(
            "/api/analyze",
            files={"resume": ("resume.txt", SAMPLE_RESUME.encode(), "text/plain")},
            data={"jd_url": url},
            headers=headers,
        )

    assert resp.status_code == 200, resp.text
    assert fetched_urls == [url]
    assert "Azure" in resp.json()["result"]["strengths"]
    assert "Kubernetes" in resp.json()["result"]["missing_skills"]
    assert resp.json()["persisted"] is True


def test_signed_in_analyze_is_tracked_without_raising(caplog, monkeypatch):
    analytics_logger = logging.getLogger("resumeiq.analytics")
    monkeypatch.setattr(analytics_logger, "disabled", False)
    monkeypatch.setattr(analytics_logger, "propagate", True)
    files = {"resume": ("resume.txt", SAMPLE_RESUME.encode(), "text/plain")}
    data = {"jd_text": JD}

    authed_client = TestClient(app)
    headers = _sign_in_smoke_user(authed_client, "smoke-analytics-user")
    with caplog.at_level(logging.INFO, logger="resumeiq.analytics"):
        resp = authed_client.post("/api/analyze", files=files, data=data, headers=headers)

    assert resp.status_code == 200, resp.text
    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert "event=report_analyzed" in messages
    assert "Jane Doe" not in messages
