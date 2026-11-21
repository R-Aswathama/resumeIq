"""Azure provider keeps public analysis and private extraction independent."""
from __future__ import annotations

import asyncio
import json
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock

from app.ai.azure_openai import AzureOpenAIProvider
from app.ai.provider import AnalysisInput


def _response(payload: object | str):
    content = payload if isinstance(payload, str) else json.dumps(payload)
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=content))]
    )


def _provider(*responses) -> Any:
    provider = AzureOpenAIProvider.__new__(AzureOpenAIProvider)
    provider._deployment = "test-model"
    provider._create = AsyncMock(side_effect=responses)
    return provider


def _input(include_resume_editor: bool) -> AnalysisInput:
    return AnalysisInput(
        resume_text="Synthetic Candidate\nSkills: Python",
        jd_text="Backend role requiring Python and Kubernetes.",
        company="Example Corp",
        role="Backend Engineer",
        candidate_name="Synthetic Candidate",
        include_resume_editor=include_resume_editor,
    )


def test_signed_in_analysis_uses_separate_public_and_private_calls():
    private = {
        "resume": {
            "schema_version": "2",
            "contact": {
                "full_name": "Synthetic Candidate",
                "email": None,
                "phone": None,
                "location": None,
                "links": [],
            },
            "summary": None,
            "education": [],
            "experience": [],
            "projects": [],
            "achievements": [],
            "skills": [{"label": "Skills", "skills": ["Python"]}],
            "section_order": ["skills"],
        },
        "proposals": [],
    }
    provider = _provider(_response({"summary": "Public report"}), _response(private))

    result = asyncio.run(provider.analyze(_input(include_resume_editor=True)))

    assert provider._create.await_count == 2
    public_params, editor_params = [call.args[0] for call in provider._create.await_args_list]
    assert "private structured-resume extractor" not in public_params["messages"][0]["content"]
    assert "private structured-resume extractor" in editor_params["messages"][0]["content"]
    assert result["summary"] == "Public report"
    assert result["resume_editor"] == private


def test_guest_analysis_uses_only_public_call():
    provider = _provider(_response({"summary": "Public report"}))

    result = asyncio.run(provider.analyze(_input(include_resume_editor=False)))

    assert provider._create.await_count == 1
    assert "resume_editor" not in result


def test_suggestion_evaluator_uses_structured_json_and_source_documents():
    provider = _provider(_response({
        "evaluations": [{
            "id": "missing-skill-1",
            "groundedness": 95,
            "role_relevance": 96,
            "actionability": 90,
            "clarity": 88,
            "hallucination_risk": 10,
            "passed": True,
            "flags": [],
            "explanation": "Job-description evidence is present.",
        }],
    }))

    result = asyncio.run(provider.evaluate_suggestions(_input(include_resume_editor=False), [{
        "id": "missing-skill-1",
        "category": "missing_skill",
        "text": "If you have hands-on experience with Kubernetes, add a specific example.",
        "reason": "The job requires Kubernetes.",
        "evidence": [{"source": "job_description", "locator": "Job description"}],
        "priority": "high",
        "confidence": 0.9,
    }]))

    assert result is not None
    assert result["evaluations"][0]["id"] == "missing-skill-1"
    params = provider._create.await_args.args[0]
    assert params["response_format"] == {"type": "json_object"}
    assert "recommendation quality evaluator" in params["messages"][0]["content"]
    assert "Kubernetes" in params["messages"][1]["content"]


def test_invalid_private_json_does_not_discard_public_report():
    provider = _provider(
        _response({"summary": "Public report"}),
        _response("not-json"),
        _response("still-not-json"),
    )

    result = asyncio.run(provider.analyze(_input(include_resume_editor=True)))

    assert result["summary"] == "Public report"
    assert "resume_editor" not in result
    assert provider._create.await_count == 3


def test_source_recovery_uses_one_dedicated_schema_call():
    source = {
        "schema_version": "2",
        "contact": {
            "full_name": "Synthetic Candidate",
            "email": None,
            "phone": None,
            "location": None,
            "links": [],
        },
        "summary": None,
        "education": [],
        "experience": [],
        "projects": [],
        "achievements": [],
        "skills": [{"label": "Skills", "skills": ["Python"]}],
        "section_order": ["skills"],
    }
    provider = _provider(_response(source))

    result = asyncio.run(provider.extract_resume_source(_input(include_resume_editor=False)))

    assert provider._create.await_count == 1
    params = provider._create.await_args.args[0]
    assert "source-resume transcriber" in params["messages"][0]["content"]
    assert result == source


def test_invalid_source_recovery_retries_then_returns_none():
    provider = _provider(_response("not-json"), _response({"contact": {}}))

    result = asyncio.run(provider.extract_resume_source(_input(include_resume_editor=False)))

    assert result is None
    assert provider._create.await_count == 2


def test_non_object_source_recovery_uses_safe_retry():
    source = {
        "contact": {"full_name": "Synthetic Candidate", "links": []},
        "skills": [{"label": "Skills", "skills": ["Python"]}],
    }
    provider = _provider(_response([]), _response(source))

    result = asyncio.run(provider.extract_resume_source(_input(include_resume_editor=False)))

    assert result is not None
    assert result["skills"][0]["skills"] == ["Python"]
    feedback = provider._create.await_args_list[1].args[0]["messages"][-1]["content"]
    assert "not valid JSON in the required schema" in feedback


def test_source_recovery_uses_validation_feedback_on_retry():
    corrected = {
        "schema_version": "2",
        "contact": {
            "full_name": "Synthetic Candidate",
            "email": None,
            "phone": None,
            "location": None,
            "links": [],
        },
        "summary": None,
        "education": [],
        "experience": [],
        "projects": [],
        "achievements": [],
        "skills": [{"label": "Skills", "skills": ["Python"]}],
        "section_order": ["skills"],
    }
    provider = _provider(
        _response(
            {
                "contact": {"full_name": "Synthetic Candidate"},
                "experience": [{"organization": "Example Corp"}],
            }
        ),
        _response(corrected),
    )

    result = asyncio.run(provider.extract_resume_source(_input(include_resume_editor=False)))

    assert result == corrected
    assert provider._create.await_count == 2
    retry_params = provider._create.await_args_list[1].args[0]
    feedback = retry_params["messages"][-1]["content"]
    assert "experience.0.title:missing" in feedback
    assert "Synthetic Candidate" not in feedback
