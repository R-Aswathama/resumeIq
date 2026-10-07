"""AI cover letter: heuristic + schema + service."""

import asyncio

from app.ai.mock import cover_letter
from app.ai.provider import AnalysisInput
from app.schemas.analysis import CoverLetter
from app.services.analysis_service import run_cover_letter


RESUME = """Rahul Sharma
rahul@example.com

Experience
- Built Python REST APIs handling 200000 requests per day.
- Reduced PostgreSQL query latency by 35 percent.

Skills
Python, PostgreSQL, Docker, Kubernetes
"""

JD = "Backend Engineer requiring Python, PostgreSQL, Docker, and Kubernetes at ExampleCorp."


def test_cover_letter_uses_resume_and_leaves_no_placeholders():
    result = cover_letter(
        AnalysisInput(resume_text=RESUME, jd_text=JD, company="ExampleCorp", role="Backend Engineer", candidate_name="Rahul Sharma"),
        tone="formal",
        length="medium",
    )

    body = result["body"]
    assert "Rahul Sharma" in body
    assert "ExampleCorp" in body
    for placeholder in ("[Company]", "[Name]", "[X]", "{{", "}}"):
        assert placeholder not in body


def test_cover_letter_length_controls_size():
    short = cover_letter(AnalysisInput(resume_text=RESUME, jd_text=JD), tone="formal", length="short")["body"]
    long = cover_letter(AnalysisInput(resume_text=RESUME, jd_text=JD), tone="formal", length="long")["body"]

    assert len(long) > len(short)


def test_cover_letter_tone_changes_greeting():
    formal = cover_letter(AnalysisInput(resume_text=RESUME, jd_text=JD), tone="formal", length="short")["body"]
    casual = cover_letter(AnalysisInput(resume_text=RESUME, jd_text=JD), tone="conversational", length="short")["body"]

    assert formal.startswith("Dear Hiring Manager,")
    assert casual.startswith("Hi there,")


def test_cover_letter_output_validates_against_schema():
    raw = cover_letter(AnalysisInput(resume_text=RESUME, jd_text=JD), tone="formal", length="medium")

    letter = CoverLetter.model_validate(raw)

    assert letter.body


def test_run_cover_letter_service_returns_letter():
    letter, provider = asyncio.run(
        run_cover_letter(resume_text=RESUME, jd_text=JD, candidate_name="Rahul Sharma", tone="conversational", length="long")
    )

    assert isinstance(letter, CoverLetter)
    assert provider
    assert "Rahul Sharma" in letter.body

