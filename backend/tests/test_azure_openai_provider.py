"""Azure provider keeps public analysis and private extraction independent."""
from __future__ import annotations

import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

from app.ai.azure_openai import AzureOpenAIProvider
from app.ai.provider import AnalysisInput


def _response(payload: dict | str):
    content = payload if isinstance(payload, str) else json.dumps(payload)
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=content))]
    )


def _provider(*responses) -> AzureOpenAIProvider:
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
            "schema_version": "1",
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
        "schema_version": "1",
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