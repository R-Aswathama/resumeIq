"""Prompt wording keeps readiness scores directional rather than predictive."""

from app.ai.prompts import SYSTEM_PROMPT
from app.schemas.analysis import AnalysisResult


def test_interview_score_is_not_presented_as_a_hiring_probability():
    assert "directional readiness estimate" in SYSTEM_PROMPT
    assert "not a literal hiring probability" in SYSTEM_PROMPT
    assert "call it interview readiness" in SYSTEM_PROMPT
    assert "never present it as a guaranteed chance" in SYSTEM_PROMPT


def test_ats_score_is_limited_to_observable_alignment_signals():
    assert "ATS ALIGNMENT ESTIMATE" in SYSTEM_PROMPT
    assert "based only on the extracted text" in SYSTEM_PROMPT
    assert "NEVER claim to validate columns" in SYSTEM_PROMPT
    assert "call this ATS alignment" in SYSTEM_PROMPT
    assert "not employer cutoffs" in SYSTEM_PROMPT
    assert "academic projects" in SYSTEM_PROMPT
    assert "Do not require senior-level" in SYSTEM_PROMPT
    assert "0–39 Needs major work" in SYSTEM_PROMPT
    assert "75–89 Good" in SYSTEM_PROMPT
    assert "90–100 Excellent" in SYSTEM_PROMPT
    assert "Freshers can honestly land in the 75–85+" in SYSTEM_PROMPT


def test_prompt_requires_human_non_robotic_voice():
    assert "not a corporate report or a generic AI chatbot" in SYSTEM_PROMPT
    assert "Do NOT open with stock phrases" in SYSTEM_PROMPT
    assert "single highest-leverage next step" in SYSTEM_PROMPT
    assert "structure/sections first" in SYSTEM_PROMPT


def test_api_schema_documents_legacy_score_semantics():
    fields = AnalysisResult.model_json_schema()["properties"]
    assert "not an employer ATS score" in fields["ats_score"]["description"]
    assert "not a hiring probability" in fields["interview_probability"]["description"]


def test_user_prompt_does_not_inject_static_company_profile_assumptions():
    from app.ai.prompts import build_user_prompt
    from app.ai.provider import AnalysisInput
    from app.services.knowledge import COMPANY_PROFILES

    prompt = build_user_prompt(
        AnalysisInput(
            resume_text="Frontend engineer experienced in React and TypeScript.",
            jd_text="Hiring Frontend Engineer at Microsoft for React and TypeScript web apps.",
            company="Microsoft",
            role="Frontend Engineer",
            company_profile=COMPANY_PROFILES["Microsoft"],
        )
    )
    assert "Company profile" not in prompt
    assert "One Microsoft" not in prompt
    assert "C#" not in prompt
    assert "vault_remediations" in SYSTEM_PROMPT