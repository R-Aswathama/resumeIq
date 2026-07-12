"""Smoke tests for the ResumeIQ backend using the heuristic (mock) analyzer."""
from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app

# Ensure tables exist (lifespan startup does this too, but be explicit for tests).
Base.metadata.create_all(bind=engine)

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


def test_health():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_companies():
    resp = client.get("/api/companies")
    assert resp.status_code == 200
    names = [c["name"] for c in resp.json()]
    assert "Microsoft" in names


def test_analyze_and_fetch_report():
    files = {"resume": ("resume.txt", SAMPLE_RESUME.encode(), "text/plain")}
    data = {"jd_text": JD, "company": "Microsoft", "role": "SDE II", "candidate_name": "Jane Doe"}

    resp = client.post("/api/analyze", files=files, data=data)
    assert resp.status_code == 200, resp.text

    body = resp.json()
    result = body["result"]

    assert 0 <= result["overall_match"] <= 100
    assert "Azure" in result["strengths"]
    assert "Kubernetes" in result["missing_skills"]
    assert result["company_scoring"]["company"] == "Microsoft"
    assert len(result["interview_questions"]) > 0
    assert len(result["roadmap"]) > 0

    report_id = body["id"]
    fetched = client.get(f"/api/reports/{report_id}")
    assert fetched.status_code == 200
    assert fetched.json()["id"] == report_id


def test_analyze_requires_job_description():
    files = {"resume": ("resume.txt", SAMPLE_RESUME.encode(), "text/plain")}
    resp = client.post("/api/analyze", files=files, data={})
    assert resp.status_code == 400
