"""Synthetic regression coverage for the evidence-first suggestion quality gate."""
from __future__ import annotations

import asyncio

from app.ai.provider import AnalysisInput, LLMProvider
from app.config import settings
from app.schemas import AnalysisResult, ResumeAddition
from app.services.suggestion_quality import evaluate_analysis_suggestions


RESUME = """Taylor Student
Projects
- Built a Python API for campus clubs serving 250 users.
Skills: Python, Docker
"""
JD = """Backend Engineer Intern
Requirements: Python, Docker, Kubernetes, and REST APIs.
"""


def _result(**overrides) -> AnalysisResult:
    payload = {
        "resume_score": 60,
        "ats_score": 55,
        "experience_match": 50,
        "overall_match": 52,
        "interview_probability": 45,
        "interview_risk": "Medium",
        "referral_ready": False,
        "referral_recommendation": "Not Yet",
        "referral_reason": "Synthetic test result.",
        "strengths": ["Python"],
        "missing_skills": [],
        "missing_projects": [],
        "bullet_improvements": [],
        "resume_additions": [],
        "roadmap": [],
        "interview_questions": [],
        "summary": "The resume is a partial match for this backend internship.",
        "target_role": "Backend Engineer Intern",
    }
    payload.update(overrides)
    return AnalysisResult.model_validate(payload)


class _Evaluator(LLMProvider):
    name = "azure_openai"

    async def analyze(self, data: AnalysisInput) -> dict:
        raise NotImplementedError

    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        return {
            "evaluations": [
                {
                    "id": item["id"],
                    "groundedness": 94,
                    "role_relevance": 92,
                    "actionability": 86,
                    "clarity": 87,
                    "hallucination_risk": 8,
                    "passed": True,
                    "flags": [],
                    "explanation": "Evidence and target-role relevance confirmed.",
                }
                for item in suggestions
            ]
        }


def _input(jd: str = JD) -> AnalysisInput:
    return AnalysisInput(resume_text=RESUME, jd_text=jd, role="Backend Engineer Intern")


def _run(result: AnalysisResult, provider: LLMProvider, *, jd: str = JD):
    return asyncio.run(evaluate_analysis_suggestions(
        result=result,
        resume_text=RESUME,
        jd_text=jd,
        provider=provider,
        analysis_input=_input(jd),
    ))


def test_unsupported_skill_recommendation_is_rejected_and_removed():
    result = _result(resume_additions=[
        ResumeAddition(
            section="Skills",
            add="Add Kubernetes to your resume.",
            reason="Kubernetes appears in the job description.",
        )
    ])

    quality = _run(result, _Evaluator())

    rejected = next(item for item in quality.suggestions if item.suggestion.id == "resume-addition-1")
    assert rejected.verification_status == "rejected"
    assert "unsupported_skill_claim" in rejected.evaluation.flags
    assert result.resume_additions == []


def test_invented_metric_in_bullet_rewrite_is_rejected():
    result = _result(bullet_improvements=[{
        "original": "Built a Python API for campus clubs serving 250 users.",
        "improved": "Built a Python API that improved performance by 40% for 250 users.",
        "reason": "Lead with measurable impact.",
    }])

    quality = _run(result, _Evaluator())

    rejected = next(item for item in quality.suggestions if item.suggestion.id == "resume-bullet-1")
    assert rejected.verification_status == "rejected"
    assert "invented_metric" in rejected.evaluation.flags
    assert result.bullet_improvements == []


def test_conditional_missing_skill_is_grounded_and_candidate_safe():
    result = _result(missing_skills=["Kubernetes"])

    quality = _run(result, _Evaluator())

    item = next(item for item in quality.suggestions if item.suggestion.id == "missing-skill-1")
    assert item.verification_status == "verified"
    assert "If you have hands-on experience with it" in item.suggestion.text
    assert item.suggestion.evidence[0].source == "job_description"


def test_duplicate_recommendations_are_merged_before_presentation():
    addition = ResumeAddition(
        section="Summary",
        add="Tailor your summary to the Backend Engineer Intern role.",
        reason="The target role is Backend Engineer Intern.",
    )
    result = _result(resume_additions=[addition, addition])

    quality = _run(result, _Evaluator())

    assert [item.suggestion.id for item in quality.suggestions].count("resume-addition-1") == 1
    assert len(result.resume_additions) == 1


def test_grounded_bullet_rewrite_preserves_existing_facts():
    result = _result(bullet_improvements=[{
        "original": "Built a Python API for campus clubs serving 250 users.",
        "improved": "Built a Python API for campus clubs serving 250 users.",
        "reason": "Lead with the existing outcome.",
    }])

    quality = _run(result, _Evaluator())

    item = next(item for item in quality.suggestions if item.suggestion.id == "resume-bullet-1")
    assert item.verification_status == "verified"
    assert item.evaluation.flags == []


class _MalformedEvaluator(_Evaluator):
    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        return {"evaluations": {"not": "a list"}}


class _PartialEvaluator(_Evaluator):
    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        return {"evaluations": []}


class _SlowEvaluator(_Evaluator):
    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        await asyncio.sleep(0.02)
        return await super().evaluate_suggestions(data, suggestions)


def test_malformed_evaluator_response_marks_result_unverified():
    result = _result(missing_skills=["Kubernetes"])

    quality = _run(result, _MalformedEvaluator())

    assert quality.summary.status == "unverified"
    assert quality.summary.evaluator == "unavailable"
    assert any(item.verification_status == "unverified" for item in quality.suggestions if item.evaluation.passed)


def test_partial_evaluator_response_is_not_treated_as_a_pass():
    result = _result(missing_skills=["Kubernetes"])

    quality = _run(result, _PartialEvaluator())

    assert quality.summary.status == "unverified"
    assert quality.summary.evaluator == "unavailable"


def test_evaluator_timeout_marks_result_unverified(monkeypatch):
    monkeypatch.setattr(settings, "suggestion_evaluation_timeout_seconds", 0.001)
    result = _result(missing_skills=["Kubernetes"])

    quality = _run(result, _SlowEvaluator())

    assert quality.summary.status == "unverified"
    assert quality.summary.unverified_count >= 1


def test_missing_job_description_is_not_presented_as_confident_advice():
    result = _result(missing_skills=["Kubernetes"])

    quality = _run(result, _Evaluator(), jd="")

    assert all(item.verification_status == "rejected" for item in quality.suggestions)
    assert all("missing_job_description" in item.evaluation.flags for item in quality.suggestions)


def test_empty_resume_keeps_low_confidence_ideas_visible_for_review():
    result = _result(missing_projects=["Build a portfolio project for the role."])

    quality = asyncio.run(evaluate_analysis_suggestions(
        result=result,
        resume_text="",
        jd_text=JD,
        provider=_Evaluator(),
        analysis_input=AnalysisInput(resume_text="", jd_text=JD, role="Backend Engineer Intern"),
    ))

    project = next(item for item in quality.suggestions if item.suggestion.id == "project-1")
    assert project.verification_status in {"needs_review", "rejected"}
