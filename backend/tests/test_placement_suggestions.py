"""Placement suggestions: heuristic detection + schema robustness."""

from app.ai.mock import analyze
from app.ai.provider import AnalysisInput
from app.schemas.analysis import AnalysisResult


INTERN_UNDER_ACHIEVEMENTS = """Jordan Lee
jordan@example.com

Summary
Aspiring software engineer.

Education
B.S. Computer Science

Achievements
- Completed a software engineering internship at Microsoft.
- Won the 2026 campus hackathon.

Skills
Python, SQL
"""


def _base_payload(**overrides) -> dict:
    payload = {
        "resume_score": 70,
        "ats_score": 70,
        "experience_match": 70,
        "overall_match": 70,
        "interview_probability": 70,
        "interview_risk": "Low",
        "referral_ready": True,
        "referral_recommendation": "Recommended",
        "referral_reason": "Good match.",
        "summary": "Solid.",
    }
    payload.update(overrides)
    return payload


# --- Heuristic (mock) detector -------------------------------------------------


def test_mock_flags_internship_buried_under_achievements():
    result = analyze(AnalysisInput(resume_text=INTERN_UNDER_ACHIEVEMENTS, jd_text="Software Engineer role."))

    suggestions = result["placement_suggestions"]
    assert any(
        s["source_section"] == "Achievements"
        and s["target_section"] == "Experience"
        and s["action"] == "expand"
        and "internship" in s["source_text"].lower()
        for s in suggestions
    )


def test_mock_ignores_internship_already_under_experience():
    resume = (
        "Jordan Lee\n\n"
        "Experience\n"
        "- Completed a software engineering internship at Microsoft.\n\n"
        "Achievements\n"
        "- Won the 2026 campus hackathon.\n"
    )
    result = analyze(AnalysisInput(resume_text=resume, jd_text="Software Engineer role."))

    assert result["placement_suggestions"] == []


def test_mock_does_not_trigger_on_internal_or_international():
    resume = (
        "Jordan Lee\n\n"
        "Achievements\n"
        "- Built an internal tool used across international teams.\n"
    )
    result = analyze(AnalysisInput(resume_text=resume, jd_text="Software Engineer role."))

    assert result["placement_suggestions"] == []


def test_mock_output_validates_against_schema():
    raw = analyze(AnalysisInput(resume_text=INTERN_UNDER_ACHIEVEMENTS, jd_text="Software Engineer role."))

    result = AnalysisResult.model_validate(raw)

    assert any(
        s.source_section == "Achievements" and s.target_section == "Experience"
        for s in result.placement_suggestions
    )


# --- Schema robustness ---------------------------------------------------------


def test_valid_placement_suggestion_parses():
    result = AnalysisResult.model_validate(_base_payload(placement_suggestions=[{
        "source_section": "Achievements",
        "target_section": "Experience",
        "source_text": "Completed a software engineering internship at Microsoft.",
        "action": "expand",
        "recommendation": "Create an Experience entry with role, dates, and contribution bullets.",
        "reason": "An internship is work experience.",
    }]))

    assert len(result.placement_suggestions) == 1
    assert result.placement_suggestions[0].target_section == "Experience"


def test_old_payload_without_field_defaults_to_empty():
    result = AnalysisResult.model_validate(_base_payload())

    assert result.placement_suggestions == []


def test_section_casing_and_action_are_normalised():
    result = AnalysisResult.model_validate(_base_payload(placement_suggestions=[{
        "source_section": "achievements",
        "target_section": "experience",
        "source_text": "Interned at Microsoft.",
        "action": "EXPAND",
        "recommendation": "Add an Experience entry.",
        "reason": "It is work experience.",
    }]))

    assert len(result.placement_suggestions) == 1
    assert result.placement_suggestions[0].source_section == "Achievements"
    assert result.placement_suggestions[0].action == "expand"


def test_invalid_noop_and_incomplete_suggestions_are_dropped():
    result = AnalysisResult.model_validate(_base_payload(placement_suggestions=[
        {"source_section": "Nonsense", "target_section": "Experience", "source_text": "x", "action": "move", "recommendation": "r", "reason": "y"},
        {"source_section": "Skills", "target_section": "Skills", "source_text": "x", "action": "move", "recommendation": "r", "reason": "y"},
        {"source_section": "Achievements", "target_section": "Experience", "source_text": "x", "action": "relocate", "recommendation": "r", "reason": "y"},
        {"source_section": "Achievements", "target_section": "Experience", "source_text": "", "action": "move", "recommendation": "r", "reason": "y"},
        "not-a-dict",
    ]))

    assert result.placement_suggestions == []


def test_duplicate_suggestions_are_deduped():
    entry = {
        "source_section": "Achievements",
        "target_section": "Experience",
        "source_text": "Interned at Microsoft.",
        "action": "expand",
        "recommendation": "Add an Experience entry.",
        "reason": "It is work experience.",
    }
    result = AnalysisResult.model_validate(_base_payload(placement_suggestions=[entry, dict(entry)]))

    assert len(result.placement_suggestions) == 1
