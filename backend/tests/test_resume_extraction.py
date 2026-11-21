"""Private model-output normalization and server-controlled ID tests."""
from __future__ import annotations

import asyncio

import pytest
from pydantic import ValidationError

from app.ai.mock import MockProvider, analyze as mock_analyze
from app.ai.provider import AnalysisInput, LLMProvider
from app.schemas.resume import ExtractedStructuredResume, ResumeSection
from app.services import analysis_service
from app.services.resume_extraction import (
    normalize_private_extraction,
    prepare_extracted_resume_payload,
)


def _payload() -> dict:
    return {
        "resume": {
            "contact": {
                "full_name": "Jane Doe",
                "email": "jane@example.com",
                "links": [
                    {
                        "label": "GitHub",
                        "url": "https://github.com/jane",
                    }
                ],
            },
            "experience": [
                {
                    "organization": "Example Corp",
                    "title": "Software Engineer",
                    "bullets": ["Built a private reporting workflow."],
                }
            ],
            "projects": [
                {
                    "name": "ResumeIQ",
                    "technologies": ["Python", "React"],
                    "bullets": ["Created an owner-scoped report editor."],
                }
            ],
            "skills": [{"label": "Languages", "skills": ["Python", "TypeScript"]}],
        },
        "proposals": [
            {
                "target": {
                    "section": "experience",
                    "entry_index": 0,
                    "item_index": 0,
                    "field_name": "text",
                },
                "operation": "replace",
                "original_text": "Built a private reporting workflow.",
                "proposed_text": "Built an owner-scoped reporting workflow with revocable sharing.",
                "reason": "The job description emphasizes secure ownership boundaries.",
                "grounding": "source_grounded",
                "source_reference": "Built a private reporting workflow.",
                "job_reference": "Design secure multi-tenant services.",
            },
            {
                "target": {
                    "section": "skills",
                    "entry_index": 0,
                    "field_name": "skills",
                },
                "operation": "add",
                "proposed_text": "Kubernetes",
                "reason": "Kubernetes is required by the role but absent from the source resume.",
                "grounding": "requires_evidence",
                "job_reference": "Production Kubernetes experience required.",
            },
        ],
    }


def test_normalization_assigns_all_ids_on_the_server():
    resume, proposals = normalize_private_extraction(_payload())

    assert resume.contact.links[0].id == "contact-github-1"
    assert resume.experience[0].id == "experience-1"
    assert resume.experience[0].bullets[0].id == "experience-1-bullet-1"
    assert resume.projects[0].id == "project-1"
    assert resume.skills[0].id == "skill-group-1"
    assert [proposal.id for proposal in proposals] == ["proposal-1", "proposal-2"]
    assert proposals[0].target.entry_id == "experience-1"
    assert proposals[0].target.item_id == "experience-1-bullet-1"
    assert proposals[1].target.entry_id == "skill-group-1"


def test_provider_cannot_supply_persisted_identifiers():
    payload = _payload()
    payload["resume"]["experience"][0]["id"] = "model-controlled-id"

    with pytest.raises(ValidationError, match="Extra inputs are not permitted"):
        normalize_private_extraction(payload)


def test_source_payload_cleanup_accepts_harmless_model_deviations():
    prepared = prepare_extracted_resume_payload(
        {
            "schema_version": 1,
            "contact": {
                "full_name": "",
                "email": "N/A",
                "phone": "",
                "location": "Not provided",
                "links": [
                    {"label": "LinkedIn", "url": "linkedin.com/in/jane"},
                    {"label": "Empty", "url": ""},
                ],
            },
            "summary": "",
            "education": None,
            "experience": [
                {
                    "organization": "Example Corp",
                    "title": "Engineer",
                    "location": "",
                    "start_date": "2024",
                    "end_date": "Present",
                    "bullets": ["Built secure services.", ""],
                }
            ],
            "projects": [],
            "achievements": None,
            "skills": [{"label": "Languages", "skills": ["Python", ""]}],
            "section_order": ["contact", "experience", "experience", "skills"],
        },
        candidate_name="Jane Doe",
    )

    resume = normalize_private_extraction({"resume": prepared, "proposals": []})[0]

    assert resume.contact.full_name == "Jane Doe"
    assert resume.contact.email is None
    assert str(resume.contact.links[0].url) == "https://linkedin.com/in/jane"
    assert resume.summary is None
    assert [bullet.text for bullet in resume.experience[0].bullets] == ["Built secure services."]
    assert resume.skills[0].skills == ["Python"]
    assert resume.section_order[:2] == [ResumeSection.EXPERIENCE, ResumeSection.SKILLS]
    assert len(resume.section_layout) == 6


def test_source_payload_cleanup_rejects_non_http_links():
    prepared = prepare_extracted_resume_payload(
        {
            "contact": {
                "full_name": "Jane Doe",
                "links": [
                    {"label": "Script", "url": "javascript:alert(1)"},
                    {"label": "Data", "url": "data:text/html,bad"},
                    {"label": "GitHub", "url": "https://github.com/jane"},
                ],
            },
            "skills": [{"label": "Languages", "skills": ["Python"]}],
        }
    )

    assert prepared["contact"]["links"] == [
        {"label": "GitHub", "url": "https://github.com/jane"}
    ]


def test_extracted_source_requires_substantive_content():
    with pytest.raises(ValidationError, match="at least one substantive section"):
        ExtractedStructuredResume.model_validate(
            {"contact": {"full_name": "Jane Doe", "links": []}}
        )

    resume = ExtractedStructuredResume.model_validate(
        {
            "contact": {"full_name": "Jane Doe", "links": []},
            "skills": [{"label": "Languages", "skills": ["Python"]}],
        }
    )
    assert resume.skills[0].skills == ["Python"]


def test_source_grounded_proposals_require_a_source_quote():
    payload = _payload()
    payload["proposals"][0].pop("source_reference")

    with pytest.raises(ValidationError, match="source_reference"):
        normalize_private_extraction(payload)


def test_evidence_required_proposals_require_a_job_quote():
    payload = _payload()
    payload["proposals"][1].pop("job_reference")

    with pytest.raises(ValidationError, match="job_reference"):
        normalize_private_extraction(payload)


def test_proposal_target_must_resolve_to_source_content():
    payload = _payload()
    payload["proposals"][0]["target"]["item_index"] = 99

    resume, proposals = normalize_private_extraction(payload)

    assert resume.contact.full_name == "Jane Doe"
    assert [proposal.id for proposal in proposals] == ["proposal-2"]


def test_proposal_target_rejects_unknown_or_unstructured_fields():
    payload = _payload()
    payload["proposals"][0]["target"]["field_name"] = "raw_latex"

    resume, proposals = normalize_private_extraction(payload)
    assert resume.contact.full_name == "Jane Doe"
    assert [proposal.id for proposal in proposals] == ["proposal-2"]

    payload = _payload()
    payload["proposals"][0]["target"].pop("entry_index")
    payload["proposals"][0]["target"].pop("item_index")

    resume, proposals = normalize_private_extraction(payload)
    assert resume.contact.full_name == "Jane Doe"
    assert [proposal.id for proposal in proposals] == ["proposal-2"]


class _PrivateOutputProvider(LLMProvider):
    name = "private-output-test"

    async def analyze(self, data: AnalysisInput) -> dict:
        result = mock_analyze(data)
        result["resume_editor"] = _payload()
        return result


class _InvalidPrivateOutputProvider(LLMProvider):
    name = "invalid-private-output-test"

    async def analyze(self, data: AnalysisInput) -> dict:
        result = mock_analyze(data)
        result["resume_editor"] = {"resume": {"contact": {}}}
        return result


def test_analysis_artifacts_keep_private_output_separate(monkeypatch):
    monkeypatch.setattr(analysis_service, "get_provider", lambda: _PrivateOutputProvider())

    artifacts = asyncio.run(
        analysis_service.run_analysis_artifacts(
            resume_text="Jane Doe\nExperience\nBuilt a private reporting workflow.\nSkills: Python",
            jd_text="Build secure Python services with Kubernetes.",
            include_resume_editor=True,
        )
    )

    assert artifacts.result.candidate_name == "Jane Doe"
    assert artifacts.provider == "private-output-test"
    assert artifacts.structured_resume is not None
    assert artifacts.structured_resume.contact.full_name == "Jane Doe"
    assert artifacts.proposals[0].id == "proposal-1"
    assert artifacts.editor_error is None


def test_invalid_private_output_does_not_discard_public_analysis(monkeypatch):
    monkeypatch.setattr(analysis_service, "get_provider", lambda: _InvalidPrivateOutputProvider())

    artifacts = asyncio.run(
        analysis_service.run_analysis_artifacts(
            resume_text="Jane Doe\nSkills: Python",
            jd_text="Build Python services.",
            include_resume_editor=True,
        )
    )

    assert 0 <= artifacts.result.overall_match <= 100
    assert artifacts.structured_resume is None
    assert artifacts.proposals == []
    assert artifacts.editor_error == "private_output_invalid"


def test_mock_provider_never_persists_an_incomplete_private_resume(monkeypatch):
    monkeypatch.setattr(analysis_service, "get_provider", lambda: MockProvider())

    artifacts = asyncio.run(
        analysis_service.run_analysis_artifacts(
            resume_text=(
                "Jane Doe\njane@example.com\nhttps://github.com/jane\n"
                "Skills: Python, Azure, Docker. Built secure backend services for five years."
            ),
            jd_text="Backend role requiring Python, Azure, Docker, and Kubernetes.",
            include_resume_editor=True,
        )
    )

    assert 0 <= artifacts.result.overall_match <= 100
    assert artifacts.structured_resume is None
    assert artifacts.proposals == []
    assert artifacts.editor_error == "private_output_unavailable"