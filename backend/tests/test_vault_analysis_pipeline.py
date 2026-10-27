"""Integration tests for Career Vault potential score & remediation pipeline."""
from __future__ import annotations

from collections.abc import Generator
import io
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401
from app.ai.provider import AnalysisInput
from app.ai.mock import MockProvider, analyze
from app.config import settings
from app.database import Base, get_db
from app.main import app
from app.models.career_vault import CareerVault
from app.schemas.resume import StructuredResume
from app.services.analysis_service import run_analysis
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session
from app.services.vault_service import save_user_vault


RESUME_TEXT = """
Alex Morgan
alex@example.com
(555) 123-4567

Summary
Software engineer with experience in Python and web applications.

Experience
Software Engineer | Acme Corp | 2022 - Present
- Built REST APIs in Python and FastAPI for customer dashboards.
- Maintained PostgreSQL queries and basic database schemas.

Skills
Python, FastAPI, SQL, Git
"""

JD_TEXT = """
Senior Distributed Systems Engineer
Requirements:
- Strong experience with Python, FastAPI, and PostgreSQL.
- Deep expertise in Kubernetes (EKS) and container orchestration.
- Proven experience with Apache Kafka or RabbitMQ event-driven messaging.
- Hands-on experience with Redis caching for high-throughput p99 latency reduction.
"""

VAULT_NOTES = """
# Engineering Log & Project Notes

## Kubernetes Cluster Overhaul
Architected and deployed Kubernetes EKS microservices cluster across 3 availability zones, achieving 99.99% uptime and zero-downtime rolling deployments.

## Kafka Streaming Pipeline
Engineered real-time Kafka event streaming architecture processing 2.5M daily transactions, eliminating 4-hour batch processing delays.

## Redis Caching Layer
Implemented Redis cluster caching layer handling 25,000 requests per second, slashing p99 database latency from 850ms to 95ms.
"""


def test_analyze_without_vault_text():
    data = AnalysisInput(
        resume_text=RESUME_TEXT,
        jd_text=JD_TEXT,
        company="TechCorp",
        role="Distributed Systems Engineer",
    )
    result = analyze(data)

    assert result["ats_score"] > 0
    assert result["potential_score"] is None
    assert result["vault_score_delta"] is None
    assert result["vault_remediations"] == []


def test_analyze_with_vault_text_surfaces_remediations_and_potential_score():
    data = AnalysisInput(
        resume_text=RESUME_TEXT,
        jd_text=JD_TEXT,
        company="TechCorp",
        role="Distributed Systems Engineer",
        vault_text=VAULT_NOTES,
    )
    result = analyze(data)

    base_ats = result["ats_score"]
    assert base_ats > 0
    assert result["potential_score"] is not None
    assert result["potential_score"] > base_ats
    assert result["vault_score_delta"] is not None
    assert result["vault_score_delta"] == result["potential_score"] - base_ats

    remediations = result["vault_remediations"]
    assert len(remediations) > 0

    reqs = [r["requirement"].lower() for r in remediations]
    # At least one of the missing JD skills found in vault should be matched
    assert any(k in reqs for k in ["kubernetes", "redis", "kafka"])

    first_rem = remediations[0]
    assert first_rem["id"].startswith("vault-rem-")
    assert len(first_rem["vault_evidence"]) > 0
    assert len(first_rem["recommended_bullet"]) > 0
    assert first_rem["score_delta"] >= 1


@pytest.mark.anyio
async def test_run_analysis_service_with_vault():
    result, provider = await run_analysis(
        resume_text=RESUME_TEXT,
        jd_text=JD_TEXT,
        company="TechCorp",
        role="Distributed Systems Engineer",
        vault_text=VAULT_NOTES,
    )
    assert result.potential_score is not None
    assert result.potential_score >= result.ats_score
    assert len(result.vault_remediations) > 0


@pytest.fixture
def session_factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'vault-analysis.db'}")
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    try:
        yield factory
    finally:
        engine.dispose()


@pytest.fixture
def client(session_factory) -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db, None)


def _create_user_with_session(session_factory, subject: str):
    with session_factory() as db:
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
        return user.id, issued.session_token, issued.csrf_token


def test_analyze_endpoint_uses_saved_vault_for_authenticated_user(client: TestClient, session_factory):
    user_id, session_token, csrf_token = _create_user_with_session(session_factory, "vault-candidate")

    # Save Career Vault notes
    with session_factory() as db:
        save_user_vault(db, user_id, VAULT_NOTES)

    client.cookies.set(settings.auth_session_cookie_name, session_token)

    fake_pdf = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
    # Provide resume text directly as well
    files = {
        "resume": ("resume.txt", io.BytesIO(RESUME_TEXT.encode("utf-8")), "text/plain"),
    }
    data = {
        "jd_text": JD_TEXT,
        "company": "TechCorp",
        "role": "Distributed Systems Engineer",
        "use_vault": "true",
    }
    headers = {
        "Origin": "http://localhost:5173",
        "X-CSRF-Token": csrf_token,
    }

    response = client.post("/api/analyze", files=files, data=data, headers=headers)
    assert response.status_code == 200, response.text
    payload = response.json()
    result = payload["result"]

    assert result["ats_score"] > 0
    assert result["potential_score"] is not None
    assert result["potential_score"] > result["ats_score"]
    assert len(result["vault_remediations"]) > 0


def test_job_guidance_uses_saved_vault(client: TestClient, session_factory, monkeypatch):
    monkeypatch.setattr(settings, "resume_editor_enabled", True)
    user_id, session_token, csrf_token = _create_user_with_session(session_factory, "vault-guidance-candidate")

    with session_factory() as db:
        save_user_vault(db, user_id, VAULT_NOTES)

    client.cookies.set(settings.auth_session_cookie_name, session_token)
    headers = {
        "Origin": "http://localhost:5173",
        "X-CSRF-Token": csrf_token,
    }

    # Create a resume
    create_resp = client.post(
        "/api/resumes",
        json={"full_name": "My Systems Resume"},
        headers=headers,
    )
    assert create_resp.status_code == 201, create_resp.text
    resume_id = create_resp.json()["resume_id"]
    current_doc = create_resp.json()["document"]

    guidance_resp = client.post(
        f"/api/resumes/{resume_id}/job-guidance",
        json={
            "document": current_doc,
            "jd_text": JD_TEXT,
            "use_vault": True,
        },
        headers=headers,
    )
    assert guidance_resp.status_code == 200, guidance_resp.text
    result = guidance_resp.json()

    assert result["ats_score"] > 0
    assert result["potential_score"] is not None
    assert result["potential_score"] >= result["ats_score"]
    assert len(result["vault_remediations"]) > 0

