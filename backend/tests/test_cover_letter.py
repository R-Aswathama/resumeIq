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
    assert letter.vault_story_used is None


def test_cover_letter_weaves_authentic_vault_story():
    vault_notes = """
    # Significant Projects
    Architected Kafka event-streaming pipeline handling 2.4M QPS with zero downtime during Black Friday.
    Mentored 6 junior engineers on distributed consensus and Raft protocols.
    """
    kafka_jd = "Backend Engineer requiring Kafka event streaming and distributed pipelines at ExampleCorp."
    raw = cover_letter(
        AnalysisInput(
            resume_text=RESUME,
            jd_text=kafka_jd,
            company="ExampleCorp",
            role="Backend Engineer",
            candidate_name="Rahul Sharma",
            vault_text=vault_notes,
        ),
        tone="formal",
        length="medium",
    )

    letter = CoverLetter.model_validate(raw)
    assert letter.vault_story_used is not None
    assert "2.4M QPS" in letter.body or "Kafka" in letter.body
    assert "career vault records" in letter.body
    assert "Rahul Sharma" in letter.body


def test_cover_letter_cherry_picks_jd_relevant_vault_story():
    vault_notes = """
    Led mobile iOS application redesign in Swift reaching 4.9 App Store rating across 100k downloads.
    Optimized distributed PostgreSQL indexing and query execution, cutting query latency by 80%.
    """
    target_jd = "Senior Database Infrastructure Engineer seeking deep expertise in PostgreSQL query latency and indexing."
    raw = cover_letter(
        AnalysisInput(
            resume_text=RESUME,
            jd_text=target_jd,
            company="DataCorp",
            role="Database Engineer",
            candidate_name="Rahul Sharma",
            vault_text=vault_notes,
        ),
        tone="conversational",
        length="medium",
    )

    letter = CoverLetter.model_validate(raw)
    assert letter.vault_story_used is not None
    # Must cherry-pick PostgreSQL story over iOS Swift story based on JD requirements
    assert "PostgreSQL" in letter.body or "query latency" in letter.body
    assert "Swift" not in letter.body


def test_run_cover_letter_service_with_vault():
    vault_notes = "Engineered multi-region failover cluster on AWS with Terraform, reducing MTTR from 45 minutes to 90 seconds."
    letter, provider = asyncio.run(
        run_cover_letter(
            resume_text=RESUME,
            jd_text=JD,
            candidate_name="Rahul Sharma",
            tone="formal",
            length="long",
            vault_text=vault_notes,
        )
    )

    assert isinstance(letter, CoverLetter)
    assert letter.vault_story_used is not None
    assert "MTTR" in letter.body or "failover" in letter.body

