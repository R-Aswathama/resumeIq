"""Heuristic ATS alignment is calibrated to observable, job-specific signals."""

from app.ai.mock import analyze
from app.ai.provider import AnalysisInput


RICH_RESUME = """Taylor Candidate
Backend Engineer
taylor@example.com | +1 555 010 2020

Summary
Backend engineer delivering reliable cloud services with measurable outcomes.

Experience
- Built Python REST APIs serving 200000 requests per day.
- Reduced PostgreSQL query latency by 35 percent.
- Deployed Docker services through CI/CD pipelines.
- Implemented Azure monitoring and production alerts.
- Led testing improvements that reduced incidents by 20 percent.
- Designed Kubernetes deployment workflows for distributed services.

Projects
- Shipped a Python and PostgreSQL API using Docker, Kubernetes, and Azure.

Skills
Python, PostgreSQL, Docker, Kubernetes, Azure, CI/CD, REST APIs, Distributed Systems

Education
B.S. Computer Science
"""


MATCHING_JD = """Backend Engineer requiring Python, PostgreSQL, Docker, Kubernetes, Azure,
CI/CD, REST APIs, and distributed systems experience."""

UNRELATED_JD = """Frontend Engineer requiring React, TypeScript, JavaScript, CSS, HTML,
GraphQL, Figma, and responsive design experience."""


def test_strong_job_specific_resume_reaches_strong_alignment_band():
    result = analyze(AnalysisInput(resume_text=RICH_RESUME, jd_text=MATCHING_JD))

    assert result["ats_score"] >= 75


def test_job_keyword_relevance_changes_ats_alignment():
    matching = analyze(AnalysisInput(resume_text=RICH_RESUME, jd_text=MATCHING_JD))
    unrelated = analyze(AnalysisInput(resume_text=RICH_RESUME, jd_text=UNRELATED_JD))

    assert matching["ats_score"] >= unrelated["ats_score"] + 15


def test_sparse_resume_can_reach_major_work_band():
    sparse_resume = "Taylor Candidate\nObjective\nSeeking an opportunity to learn and grow in software."
    result = analyze(AnalysisInput(resume_text=sparse_resume, jd_text=MATCHING_JD))

    assert result["ats_score"] < 40