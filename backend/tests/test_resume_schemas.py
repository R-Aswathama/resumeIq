"""Validation tests for private resume editor contracts."""
from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.schemas.resume import (
    ProposalDecisionState,
    ResumeDocumentSaveRequest,
    ResumeJobGuidanceRequest,
    ResumeProposal,
    ResumeProposalDecision,
    StructuredResume,
)


def _resume_payload() -> dict:
    return {
        "contact": {
            "full_name": "Rahul Sharma",
            "email": "rahul@example.com",
            "location": "Hyderabad, India",
            "links": [
                {
                    "id": "github",
                    "label": "GitHub",
                    "url": "https://github.com/example",
                }
            ],
        },
        "summary": "Software engineer building secure cloud products.",
        "experience": [
            {
                "id": "experience-1",
                "organization": "Example Corp",
                "title": "Software Engineer",
                "start_date": "May 2024",
                "end_date": "Present",
                "bullets": [
                    {
                        "id": "experience-1-bullet-1",
                        "text": "Built an owner-scoped reporting workflow.",
                    }
                ],
            }
        ],
        "skills": [
            {
                "id": "skills-languages",
                "label": "Languages",
                "skills": ["Python", "TypeScript"],
            }
        ],
    }


def test_structured_resume_accepts_owner_data_and_serializes_links():
    resume = StructuredResume.model_validate(_resume_payload())

    assert resume.contact.full_name == "Rahul Sharma"
    assert resume.experience[0].bullets[0].id == "experience-1-bullet-1"
    assert resume.experience[0].title_bold is False
    assert resume.model_dump(mode="json")["contact"]["links"][0]["url"] == "https://github.com/example"


def test_structured_resume_preserves_bold_experience_title_choice():
    payload = _resume_payload()
    payload["experience"][0]["title_bold"] = True

    resume = StructuredResume.model_validate(payload)

    assert resume.experience[0].title_bold is True


@pytest.mark.parametrize("organization", [None, pytest.param("missing", id="omitted")])
def test_structured_resume_allows_experience_without_an_organization(organization):
    payload = _resume_payload()
    if organization == "missing":
        payload["experience"][0].pop("organization")
    else:
        payload["experience"][0]["organization"] = organization

    resume = StructuredResume.model_validate(payload)

    assert resume.experience[0].organization is None
    assert resume.experience[0].title == "Software Engineer"


@pytest.mark.parametrize(
    ("path", "value"),
    [
        (("contact", "email"), "not-an-email"),
        (("contact", "links", 0, "url"), "file:///etc/passwd"),
        (("experience", 0, "id"), "../unsafe"),
    ],
)
def test_structured_resume_rejects_invalid_private_fields(path, value):
    payload = _resume_payload()
    target = payload
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value

    with pytest.raises(ValidationError):
        StructuredResume.model_validate(payload)


def test_structured_resume_rejects_duplicate_section_order():
    payload = _resume_payload()
    payload["section_order"] = ["experience", "experience"]

    with pytest.raises(ValidationError, match="cannot contain duplicates"):
        StructuredResume.model_validate(payload)


def test_proposal_requires_text_for_add_or_replace():
    with pytest.raises(ValidationError, match="proposed_text is required"):
        ResumeProposal.model_validate(
            {
                "id": "proposal-1",
                "target": {"section": "skills", "field_name": "skills"},
                "operation": "add",
                "reason": "The job description asks for this skill.",
                "grounding": "requires_evidence",
            }
        )


def test_edited_proposal_decision_requires_user_text():
    with pytest.raises(ValidationError, match="edited_text is required"):
        ResumeProposalDecision(
            proposal_id="proposal-1",
            state=ProposalDecisionState.EDITED,
        )


def test_save_request_requires_truthfulness_confirmation():
    with pytest.raises(ValidationError):
        ResumeDocumentSaveRequest.model_validate(
            {
                "document": _resume_payload(),
                "decisions": [],
                "base_version": 1,
                "truthfulness_confirmed": False,
            }
        )


def test_resume_contract_rejects_raw_latex_surface():
    payload = _resume_payload()
    payload["latex_source"] = r"\\input{/etc/passwd}"

    with pytest.raises(ValidationError, match="Extra inputs are not permitted"):
        StructuredResume.model_validate(payload)


def test_job_guidance_requires_exactly_one_description_source():
    url_request = ResumeJobGuidanceRequest.model_validate(
        {"document": _resume_payload(), "jd_url": "https://jobs.example.test/123"}
    )
    text_request = ResumeJobGuidanceRequest.model_validate(
        {
            "document": _resume_payload(),
            "jd_text": "Example Corp needs a Python engineer for secure backend services.",
        }
    )

    assert str(url_request.jd_url).startswith("https://jobs.example.test/123")
    assert text_request.jd_text.startswith("Example Corp")
    with pytest.raises(ValidationError, match="exactly one"):
        ResumeJobGuidanceRequest.model_validate({"document": _resume_payload()})
    with pytest.raises(ValidationError, match="exactly one"):
        ResumeJobGuidanceRequest.model_validate(
            {
                "document": _resume_payload(),
                "jd_text": "Example Corp needs a Python engineer for secure backend services.",
                "jd_url": "https://jobs.example.test/123",
            }
        )
    with pytest.raises(ValidationError):
        ResumeJobGuidanceRequest.model_validate(
            {"document": _resume_payload(), "jd_text": "x" * 50_001}
        )