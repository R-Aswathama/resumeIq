"""Job-agnostic resume review: heuristic + schema + service."""

import asyncio

from app.ai.mock import review
from app.ai.provider import AnalysisInput
from app.schemas.analysis import ResumeReview
from app.services.analysis_service import run_review


INTERN_UNDER_ACHIEVEMENTS = """Jordan Lee
jordan@example.com

Education
B.S. Computer Science

Achievements
- Completed a software engineering internship at Microsoft.
- Won the 2026 campus hackathon.

Skills
Python, SQL
"""

THIN_RESUME = "Jordan Lee\nExperience\nWorked on things.\n"


def test_review_returns_quality_and_structure_without_scores():
    result = review(AnalysisInput(resume_text=INTERN_UNDER_ACHIEVEMENTS, jd_text=""))

    assert set(result) == {"strengths", "fixes", "bullet_improvements", "placement_suggestions", "summary"}
    for score_key in ("resume_score", "ats_score", "overall_match", "score"):
        assert score_key not in result
    assert result["strengths"]
    assert isinstance(result["summary"], str) and result["summary"]


def test_review_detects_misplaced_internship():
    result = review(AnalysisInput(resume_text=INTERN_UNDER_ACHIEVEMENTS, jd_text=""))

    assert any(
        suggestion["source_section"] == "Achievements" and suggestion["target_section"] == "Experience"
        for suggestion in result["placement_suggestions"]
    )


def test_review_suggests_summary_and_contact_fixes_for_thin_resume():
    result = review(AnalysisInput(resume_text=THIN_RESUME, jd_text=""))

    sections = {fix["section"] for fix in result["fixes"]}
    assert "Summary" in sections
    assert "Contact" in sections


def test_review_output_validates_against_schema():
    raw = review(AnalysisInput(resume_text=INTERN_UNDER_ACHIEVEMENTS, jd_text=""))

    result = ResumeReview.model_validate(raw)

    assert result.summary
    assert any(suggestion.target_section == "Experience" for suggestion in result.placement_suggestions)


def test_review_schema_has_no_score_fields():
    assert set(ResumeReview.model_fields) == {
        "strengths",
        "fixes",
        "bullet_improvements",
        "placement_suggestions",
        "summary",
    }


def test_run_review_service_returns_review():
    result, provider = asyncio.run(
        run_review(resume_text=INTERN_UNDER_ACHIEVEMENTS, candidate_name="Jordan Lee")
    )

    assert isinstance(result, ResumeReview)
    assert provider
    assert result.summary


def test_review_uses_career_vault_metrics_and_surfaces_missing_wins():
    from app.ai.prompts import build_review_user_prompt

    resume_text = """Jordan Lee
jordan@example.com
Experience
- Worked on database query performance for our analytics service.
"""
    vault_text = """Acme Cloud:
- Rewrote PostgreSQL database query indexing, cutting p99 latency by 45% across 2M daily queries.
- Migrated 12 legacy batch jobs to Kubernetes, saving $90k annually."""

    prompt = build_review_user_prompt(
        AnalysisInput(resume_text=resume_text, jd_text="", candidate_name="Jordan Lee", vault_text=vault_text)
    )
    assert "<<<CAREER_VAULT_START>>>" in prompt
    assert "45%" in prompt

    result, _provider = asyncio.run(
        run_review(resume_text=resume_text, candidate_name="Jordan Lee", vault_text=vault_text)
    )
    assert any("45%" in b.improved or "2M" in b.improved for b in result.bullet_improvements)
    assert any("Career Vault" in fix.add or "$90k" in fix.add for fix in result.fixes)
    assert "Career Vault" in result.summary

