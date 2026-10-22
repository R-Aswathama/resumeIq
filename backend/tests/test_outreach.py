"""Recruiter Outreach Kit: heuristic + schema + service tests."""

import asyncio

from app.ai.mock import outreach_kit
from app.ai.provider import AnalysisInput
from app.schemas.analysis import OutreachKit
from app.services.analysis_service import run_outreach_kit


RESUME = """Rahul Sharma
rahul@example.com

Experience
- Built Python REST APIs handling 200000 requests per day.
- Reduced PostgreSQL query latency by 35 percent.

Skills
Python, PostgreSQL, Docker, Kubernetes
"""

JD = "Backend Engineer requiring Python, PostgreSQL, Docker, and Kubernetes at ExampleCorp."


def test_outreach_kit_linkedin_connection_note_strictly_under_300_chars():
    for role in ("recruiter", "hiring_manager", "alumni_peer"):
        result = outreach_kit(
            AnalysisInput(
                resume_text=RESUME,
                jd_text=JD,
                company="ExampleCorp",
                role="Backend Engineer",
                candidate_name="Rahul Sharma",
            ),
            recipient_role=role,
        )
        note = result["linkedin_connection_note"]
        assert len(note) <= 300
        assert "ExampleCorp" in note or "your" in note
        assert len(note) > 20


def test_outreach_kit_contains_all_channels_and_search_query():
    result = outreach_kit(
        AnalysisInput(
            resume_text=RESUME,
            jd_text=JD,
            company="ExampleCorp",
            role="Backend Engineer",
            candidate_name="Rahul Sharma",
        ),
        recipient_role="recruiter",
    )

    assert "email_subject" in result
    assert "Backend Engineer" in result["email_subject"]
    assert "Rahul Sharma" in result["email_subject"]

    assert "cold_email_body" in result
    assert "ExampleCorp" in result["cold_email_body"]
    assert "Rahul Sharma" in result["cold_email_body"]

    assert "follow_up_email_body" in result
    assert "Following up" in result["follow_up_email_body"]

    assert "linkedin_inmail" in result
    assert "Backend Engineer" in result["linkedin_inmail"]

    assert "search_query_linkedin" in result
    assert "ExampleCorp" in result["search_query_linkedin"]
    assert "linkedin.com/in" in result["search_query_linkedin"]


def test_outreach_kit_validates_against_pydantic_schema():
    raw = outreach_kit(
        AnalysisInput(resume_text=RESUME, jd_text=JD),
        recipient_role="recruiter",
    )

    kit = OutreachKit.model_validate(raw)
    assert kit.linkedin_connection_note
    assert len(kit.linkedin_connection_note) <= 300
    assert kit.email_subject
    assert kit.cold_email_body
    assert kit.follow_up_email_body
    assert kit.search_query_linkedin


def test_outreach_kit_weaves_authentic_vault_story():
    vault_notes = """
    # High Impact Projects
    Architected Kafka event-streaming pipeline handling 2.4M QPS with zero downtime during Black Friday.
    """
    kafka_jd = "Distributed Systems Engineer requiring Kafka streaming architecture at StreamingCorp."
    raw = outreach_kit(
        AnalysisInput(
            resume_text=RESUME,
            jd_text=kafka_jd,
            company="StreamingCorp",
            role="Distributed Systems Engineer",
            candidate_name="Rahul Sharma",
            vault_text=vault_notes,
        ),
        recipient_role="hiring_manager",
    )

    kit = OutreachKit.model_validate(raw)
    assert kit.vault_story_used is not None
    assert "Kafka" in kit.cold_email_body or "2.4M QPS" in kit.cold_email_body
    assert len(kit.linkedin_connection_note) <= 300


def test_run_outreach_kit_service():
    kit, provider = asyncio.run(
        run_outreach_kit(
            resume_text=RESUME,
            jd_text=JD,
            company="ExampleCorp",
            role="Backend Engineer",
            candidate_name="Rahul Sharma",
            recipient_role="recruiter",
        )
    )

    assert isinstance(kit, OutreachKit)
    assert provider
    assert len(kit.linkedin_connection_note) <= 300
    assert "Rahul Sharma" in kit.cold_email_body
