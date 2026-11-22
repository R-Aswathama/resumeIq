"""Synthetic regression coverage for the evidence-first suggestion quality gate."""
from __future__ import annotations

import asyncio

import pytest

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


def _input(jd: str = JD, *, resume: str = RESUME) -> AnalysisInput:
    return AnalysisInput(resume_text=resume, jd_text=jd, role="Backend Engineer Intern")


def _run(result: AnalysisResult, provider: LLMProvider, *, jd: str = JD, resume: str = RESUME):
    return asyncio.run(evaluate_analysis_suggestions(
        result=result,
        resume_text=resume,
        jd_text=jd,
        provider=provider,
        analysis_input=_input(jd, resume=resume),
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


def _roadmap_item(skill: str) -> dict:
    return {"skill": skill, "match_gain": 5, "resource": "Official documentation", "hours": 8}


@pytest.mark.parametrize("requirements", [
    ["Redis", "Kafka", "Docker", "Kubernetes", "SQL"],
    ["Snowflake", "Snowpipe", "Snowpark"],
], ids=["known-skills", "unrecognized-requirements"])
def test_requirement_identity_preserves_distinct_recommendations(requirements):
    result = _result(
        summary="",
        missing_skills=requirements,
        roadmap=[_roadmap_item(skill) for skill in requirements],
    )

    quality = _run(result, _Evaluator(), jd="Backend Engineer Intern\nRequirements: " + ", ".join(requirements))

    assert {item.suggestion.id for item in quality.suggestions} == {
        f"{category}-{index + 1}"
        for category in ("missing-skill", "roadmap")
        for index in range(len(requirements))
    }
    assert result.missing_skills == requirements
    assert [item.skill for item in result.roadmap] == requirements
    assert all(item.verification_status in {"verified", "needs_review"} for item in quality.suggestions)


@pytest.mark.parametrize("skill", ["Kubernetes", "Snowflake"])
def test_requirement_identity_still_suppresses_genuine_duplicates(skill):
    duplicates = [skill, f" {skill.lower()} "]
    result = _result(
        summary="",
        missing_skills=duplicates,
        roadmap=[_roadmap_item(item) for item in duplicates],
    )

    quality = _run(result, _Evaluator(), jd=f"Backend Engineer Intern\nRequirements: {skill}")

    assert {item.suggestion.id for item in quality.suggestions} == {"missing-skill-1", "roadmap-1"}
    assert [item.skill for item in result.roadmap] == [skill]


@pytest.mark.parametrize("source_bullet", [
    "Built a Python API serving 250 users across campus.",
    "Built a Python  API serving 250\n    users across\tcampus.",
], ids=["earlier-unrelated-line", "wrapped-whitespace"])
def test_original_bullet_is_located_instead_of_an_earlier_shared_token(source_bullet):
    original = "Built a Python API serving 250 users across campus."
    result = _result(summary="", bullet_improvements=[{"original": original, "improved": original}])

    quality = _run(result, _Evaluator(), resume=f"Skills: Python, Docker\nProjects\n- {source_bullet}")

    item = quality.suggestions[0]
    assert item.verification_status == "verified"
    assert item.evaluation.flags == []
    assert " ".join((item.suggestion.evidence[0].excerpt or "").split()) == original
    assert len(result.bullet_improvements) == 1


def test_original_bullet_metrics_past_display_limit_remain_grounded():
    original = (
        "Built a Python API "
        + "with documented endpoints and input validation " * 12
        + "serving 250 users across campus."
    )
    assert original.index("250 users") > 500
    result = _result(summary="", bullet_improvements=[{"original": original, "improved": original}])

    quality = _run(result, _Evaluator(), resume=f"Projects\n- {original}")

    item = quality.suggestions[0]
    assert item.verification_status == "verified"
    excerpt = item.suggestion.evidence[0].excerpt
    assert excerpt is not None and len(excerpt) <= 500
    assert "250 users" not in excerpt
    assert len(result.bullet_improvements) == 1


def test_original_bullet_must_exist_in_source_not_just_share_words():
    original = "Built a Python API for regional hospitals."
    result = _result(summary="", bullet_improvements=[{"original": original, "improved": original}])

    quality = _run(result, _Evaluator())

    item = quality.suggestions[0]
    assert item.verification_status == "rejected"
    assert "rewritten_bullet_not_in_resume" in item.evaluation.flags
    assert item.suggestion.evidence[0].excerpt is None
    assert result.bullet_improvements == []


@pytest.mark.parametrize("ending", [" across campus.", "."])
def test_original_bullet_rejects_changed_metrics_even_if_elsewhere_in_resume(ending):
    original = f"Built a Python API serving 250 users{ending}"
    result = _result(summary="", bullet_improvements=[{
        "original": original,
        "improved": original.replace("250", "900"),
    }])

    quality = _run(
        result, _Evaluator(),
        resume=f"Projects\n- {original}\n- Load-tested a separate service with 900 users.",
    )

    item = quality.suggestions[0]
    assert item.verification_status == "rejected"
    assert "invented_metric" in item.evaluation.flags
    assert result.bullet_improvements == []


def test_distinct_source_bullets_are_not_merged_by_boilerplate():
    originals = [
        "Built a Python API serving 250 users across campus.",
        "Built a Python API serving 450 users across campus.",
    ]
    result = _result(summary="", bullet_improvements=[
        {"original": original, "improved": original} for original in originals
    ])

    quality = _run(result, _Evaluator(), resume="\n".join(f"- {original}" for original in originals))

    assert len(quality.suggestions) == 2
    assert all(item.verification_status == "verified" for item in quality.suggestions)
    assert len(result.bullet_improvements) == 2


@pytest.mark.parametrize("group", ["resume_additions", "missing_projects"])
def test_distinct_requirements_in_free_text_recommendations_are_preserved(group):
    skills = ["Redis", "Kafka", "Kubernetes"]
    texts = [
        f"Build a small {skill} project with tests, documentation, and deployment instructions; "
        "add it to your resume only if you have completed it."
        for skill in skills
    ]
    values = [
        {"section": "Projects", "add": text, "reason": f"The role requests {skill}."}
        for skill, text in zip(skills, texts)
    ] if group == "resume_additions" else texts
    result = _result(summary="", **{group: values})

    quality = _run(result, _Evaluator(), jd="Backend Engineer Intern\nRequirements: " + ", ".join(skills))

    assert len(quality.suggestions) == len(skills)
    assert len(getattr(result, group)) == len(skills)
    assert all(item.verification_status == "verified" for item in quality.suggestions)


def _recommendation_result() -> AnalysisResult:
    return _result(
        summary="",
        missing_skills=["Kubernetes"],
        resume_additions=[ResumeAddition(
            section="Summary",
            add="Tailor your summary to the Backend Engineer Intern role.",
            reason="The target role is Backend Engineer Intern.",
        )],
        bullet_improvements=[{
            "original": "Built a Python API for campus clubs serving 250 users.",
            "improved": "Built a Python API for campus clubs serving 250 users.",
        }],
        missing_projects=["Build a Kubernetes deployment project."],
        roadmap=[_roadmap_item("Kubernetes")],
    )


class _BatchEvaluator(_Evaluator):
    def __init__(self, shape: str):
        self.shape = shape

    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        response = await super().evaluate_suggestions(data, suggestions)
        assert response is not None
        evaluations = response["evaluations"]
        rejected = {
            **evaluations[0],
            "passed": False,
            "flags": ["unsupported_claim"],
            "explanation": "Synthetic provider rejection.",
        }
        if self.shape == "duplicate-reject-first":
            evaluations.insert(0, rejected)
        elif self.shape == "duplicate-reject-last":
            evaluations.append(rejected)
        elif self.shape == "missing":
            evaluations = [rejected, *evaluations[1:-1]]
        elif self.shape == "extra":
            evaluations = [rejected, *evaluations[1:], {**evaluations[0], "id": "unexpected-id"}]
        elif self.shape == "unexpected":
            evaluations = [rejected, *evaluations[1:-1], {**evaluations[-1], "id": "unexpected-id"}]
        elif self.shape == "duplicate-replaces-missing":
            evaluations = [rejected, *evaluations[1:-1], evaluations[0]]
        elif self.shape == "valid":
            evaluations.reverse()
        else:
            raise AssertionError(self.shape)
        return {"evaluations": evaluations}


@pytest.mark.parametrize("shape", [
    "duplicate-reject-first", "duplicate-reject-last", "missing", "extra",
    "unexpected", "duplicate-replaces-missing",
])
def test_malformed_evaluator_batch_is_discarded_before_consuming_scores(shape):
    result = _recommendation_result()
    before = result.model_dump()

    quality = _run(result, _BatchEvaluator(shape))

    assert {item.verification_status for item in quality.suggestions} == {"unverified"}
    assert all(item.evaluation.passed and not item.evaluation.flags for item in quality.suggestions)
    assert quality.summary.evaluator == "unavailable"
    assert quality.summary.status == "unverified"
    assert quality.summary.evaluated_count == quality.summary.unverified_count == 5
    assert quality.summary.verified_count == quality.summary.needs_review_count == quality.summary.rejected_count == 0
    for group in ("missing_skills", "resume_additions", "bullet_improvements", "missing_projects", "roadmap"):
        assert result.model_dump()[group] == before[group]


def test_complete_evaluator_batch_can_verify_each_requested_id_in_any_order():
    quality = _run(_recommendation_result(), _BatchEvaluator("valid"))

    assert {item.verification_status for item in quality.suggestions} == {"verified"}
    assert quality.summary.evaluator == "azure_openai"
    assert quality.summary.status == "verified"
    assert quality.summary.evaluated_count == quality.summary.verified_count == 5
    assert quality.summary.needs_review_count == quality.summary.rejected_count == quality.summary.unverified_count == 0


class _ScoredEvaluator(_Evaluator):
    def __init__(self, **scores):
        self.scores = scores

    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        response = await super().evaluate_suggestions(data, suggestions)
        assert response is not None
        for item in response["evaluations"]:
            item.update(self.scores)
        return response


@pytest.mark.parametrize(("scores", "status"), [
    ({"groundedness": 0, "role_relevance": 0, "flags": ["needs_source_review"]}, "needs_review"),
    ({"flags": ["needs_source_review"]}, "needs_review"),
    ({"flags": ["manual_review_required"]}, "needs_review"),
    ({"groundedness": 0, "role_relevance": 0}, "needs_review"),
    ({"groundedness": 64}, "needs_review"),
    ({"role_relevance": 64}, "needs_review"),
    ({"groundedness": 65, "role_relevance": 65}, "verified"),
    ({"groundedness": 66, "role_relevance": 66}, "verified"),
    ({"hallucination_risk": 44}, "verified"),
    ({"hallucination_risk": 45}, "needs_review"),
])
def test_verification_policy_preserves_review_flags_scores_and_legacy_arrays(scores, status):
    result = _recommendation_result()
    before = result.model_dump()

    quality = _run(result, _ScoredEvaluator(**scores))

    assert {item.verification_status for item in quality.suggestions} == {status}
    assert all(item.evaluation.passed for item in quality.suggestions)
    assert all(item.evaluation.flags == scores.get("flags", []) for item in quality.suggestions)
    assert quality.summary.status == ("partially_verified" if status == "needs_review" else "verified")
    assert quality.summary.evaluated_count == 5
    assert quality.summary.needs_review_count == (5 if status == "needs_review" else 0)
    assert quality.summary.verified_count == (5 if status == "verified" else 0)
    assert quality.summary.rejected_count == quality.summary.unverified_count == 0
    for group in ("missing_skills", "resume_additions", "bullet_improvements", "missing_projects", "roadmap"):
        assert result.model_dump()[group] == before[group]


@pytest.mark.parametrize("scores", [
    {"passed": False},
    {"flags": ["unsupported_claim"]},
    {"groundedness": 0, "role_relevance": 0, "flags": ["needs_source_review", "unsupported_claim"]},
])
def test_provider_hard_failure_still_rejects_instead_of_requesting_review(scores):
    result = _recommendation_result()

    quality = _run(result, _ScoredEvaluator(**scores))

    assert {item.verification_status for item in quality.suggestions} == {"rejected"}
    assert quality.summary.status == "partially_verified"
    assert quality.summary.evaluated_count == quality.summary.rejected_count == 5
    assert quality.summary.verified_count == quality.summary.needs_review_count == quality.summary.unverified_count == 0
    assert result.missing_skills == result.resume_additions == result.bullet_improvements == result.missing_projects == result.roadmap == []


def test_sanitize_and_quality_gate_block_placeholders_duplicates_and_already_present_skills():
    from app.schemas.analysis import ResumeReview
    from app.services.suggestion_quality import sanitize_analysis_lists, sanitize_review_result

    resume = (
        "Jane Doe\n"
        "Experience\n"
        "- Worked on Python APIs deployed on k8s clusters.\n"
        "- Built PostgreSQL billing pipelines serving 2M requests.\n"
    )
    jd = "Required: Python, Kubernetes, Redis, Terraform."

    result = _result(
        strengths=["Python", "python", "PostgreSQL", "Postgres"],
        missing_skills=["Kubernetes", "k8s", "Redis", "redis", "Terraform"],
        bullet_improvements=[
            {
                "original": "Worked on Python APIs deployed on k8s clusters.",
                "improved": "Engineered Python APIs deployed on k8s clusters cutting latency by <X>%.",
                "reason": "Placeholder rewrite must be dropped.",
            },
            {
                "original": "Built PostgreSQL billing pipelines serving 2M requests.",
                "improved": "Built PostgreSQL billing pipelines serving 2M requests.",
                "reason": "No-op rewrite must be dropped.",
            },
            {
                "original": "Worked on Python APIs deployed on k8s clusters.",
                "improved": "Engineered Python APIs deployed across k8s clusters for production traffic.",
                "reason": "Clean factual rewrite.",
            },
            {
                "original": "Worked on Python APIs deployed on k8s clusters.",
                "improved": "Architected Python APIs deployed on k8s clusters for backend services.",
                "reason": "Duplicate target bullet must be dropped.",
            },
        ],
        resume_additions=[
            {"section": "Skills", "add": "Add Redis caching if you have hands-on experience.", "reason": "JD match."},
            {"section": "Skills", "add": "Add Redis caching if you have hands-on experience.", "reason": "Duplicate."},
            {"section": "Experience", "add": "Add <X>% speedup to your API bullet.", "reason": "Placeholder."},
        ],
    )

    sanitize_analysis_lists(result, resume, jd)

    # Deduplicated strengths; Kubernetes/k8s dropped from missing_skills because k8s is already in resume!
    assert result.strengths == ["Python", "PostgreSQL"]
    assert result.missing_skills == ["Redis", "Terraform"]
    # Placeholder, no-op, and duplicate rewrites removed -> only 1 clean rewrite survives
    assert len(result.bullet_improvements) == 1
    assert "<X>" not in result.bullet_improvements[0].improved
    assert len(result.resume_additions) == 1

    # Also verify deterministic gate hard-rejects placeholders directly
    placeholder_result = _result(
        summary="",
        bullet_improvements=[
            {
                "original": "Worked on Python APIs deployed on k8s clusters.",
                "improved": "Engineered Python APIs improving latency by <X>%.",
                "reason": "Has placeholder.",
            }
        ],
    )
    quality = _run(placeholder_result, _Evaluator(), resume=resume, jd=jd)
    assert quality.suggestions[0].verification_status == "rejected"
    assert "contains_placeholder" in quality.suggestions[0].evaluation.flags
    assert placeholder_result.bullet_improvements == []

    # Verify sanitize_review_result also blocks placeholders, duplicates, and ungrounded bullets
    review = ResumeReview(
        strengths=["Strong backend skills", "Strong backend skills"],
        fixes=[
            {"section": "Summary", "add": "Add a concise 2-line backend summary.", "reason": "Clarity."},
            {"section": "Summary", "add": "Add a concise 2-line backend summary.", "reason": "Dup."},
            {"section": "Experience", "add": "Add [metric] to every bullet.", "reason": "Placeholder."},
        ],
        bullet_improvements=[
            {
                "original": "Worked on nonexistent fake bullet.",
                "improved": "Engineered nonexistent fake bullet.",
                "reason": "Not in resume.",
            },
            {
                "original": "Worked on Python APIs deployed on k8s clusters.",
                "improved": "Engineered Python APIs deployed on k8s clusters with <N> users.",
                "reason": "Placeholder.",
            },
            {
                "original": "Worked on Python APIs deployed on k8s clusters.",
                "improved": "Engineered production Python APIs deployed on k8s clusters.",
                "reason": "Valid factual rewrite.",
            },
        ],
        summary="Clean review.",
    )
    sanitize_review_result(review, resume)
    assert review.strengths == ["Strong backend skills"]
    assert len(review.fixes) == 1
    assert len(review.bullet_improvements) == 1
    assert review.bullet_improvements[0].improved == "Engineered production Python APIs deployed on k8s clusters."
