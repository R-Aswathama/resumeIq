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
    ResumePresentation,
    StructuredResume,
)
from app.services.resume_document_service import new_resume_document_defaults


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


def _flexible_resume_payload() -> dict:
    payload = _resume_payload()
    payload.update(
        {
            "schema_version": "2",
            "education": [
                {
                    "id": "education-1",
                    "institution": "Example University",
                    "credential": "B.S. Computer Science",
                    "gpa": "3.8/4.0",
                    "honors": ["Dean's List"],
                    "coursework": ["Distributed Systems"],
                    "links": [
                        {
                            "id": "education-link-1",
                            "label": "Program",
                            "url": "https://example.edu/computer-science",
                        }
                    ],
                }
            ],
            "projects": [
                {
                    "id": "project-1",
                    "name": "ResumeIQ",
                    "subtitle": "Resume builder",
                    "location": "Remote",
                    "start_date": "2025",
                    "end_date": "Present",
                    "links": [],
                    "technologies": ["FastAPI", "React"],
                    "bullets": [],
                }
            ],
            "custom_sections": [
                {
                    "id": "custom-certifications",
                    "entries": [
                        {
                            "id": "certification-1",
                            "heading": "Azure Developer Associate",
                            "subheading": "Microsoft",
                            "end_date": "2026",
                            "description": "Validated cloud application development skills.",
                            "links": [],
                            "bullets": [],
                        }
                    ],
                }
            ],
            "section_layout": [
                {"section_id": "summary", "section_type": "summary", "title": "Profile"},
                {"section_id": "experience", "section_type": "experience", "title": "Experience"},
                {"section_id": "projects", "section_type": "projects", "title": "Projects"},
                {"section_id": "education", "section_type": "education", "title": "Education"},
                {"section_id": "custom-certifications", "section_type": "custom", "title": "Certifications"},
                {"section_id": "skills", "section_type": "skills", "title": "Skills"},
                {"section_id": "achievements", "section_type": "achievements", "title": "Achievements", "visible": False},
            ],
        }
    )
    return payload


def test_structured_resume_accepts_owner_data_and_serializes_links():
    resume = StructuredResume.model_validate(_resume_payload())

    assert resume.contact.full_name == "Rahul Sharma"
    assert resume.experience[0].bullets[0].id == "experience-1-bullet-1"
    assert resume.experience[0].title_bold is False
    assert resume.model_dump(mode="json")["contact"]["links"][0]["url"] == "https://github.com/example"


def test_flexible_resume_round_trips_layout_custom_sections_and_optional_fields():
    resume = StructuredResume.model_validate(_flexible_resume_payload())
    serialized = resume.model_dump(mode="json")

    assert resume.schema_version == "2"
    assert resume.section_order == [
        "summary",
        "experience",
        "projects",
        "education",
        "skills",
        "achievements",
    ]
    assert serialized["education"][0]["gpa"] == "3.8/4.0"
    assert serialized["projects"][0]["subtitle"] == "Resume builder"
    assert serialized["custom_sections"][0]["entries"][0]["heading"] == "Azure Developer Associate"
    assert StructuredResume.model_validate(serialized).model_dump(mode="json") == serialized


def test_resume_presentation_defaults_are_strict_and_stable():
    presentation = ResumePresentation.model_validate({"template_id": "professional"})

    assert presentation.model_dump(mode="json") == {
        "template_id": "professional",
        "style_options": {},
    }
    assert presentation.style_options.style_revision is None
    assert "style_revision" not in presentation.style_options.model_dump(mode="json")
    with pytest.raises(ValidationError):
        ResumePresentation.model_validate(
            {"template_id": "professional", "style_options": {"custom_css": "body{}"}}
        )

    styled = ResumePresentation.model_validate(
        {
            "template_id": "compact",
            "style_options": {
                "style_revision": "style-v2",
                "font_family": "libertinus",
                "density": "spacious",
                "margin": "narrow",
                "heading_style": "clean",
                "accent_color": "teal",
                "contact_icons": False,
            },
        }
    )
    assert styled.style_options.style_revision == "style-v2"
    assert styled.style_options.model_dump(mode="json")["style_revision"] == "style-v2"
    with pytest.raises(ValidationError):
        ResumePresentation.model_validate(
            {
                "template_id": "professional",
                "style_options": {"style_revision": "style-v1"},
            }
        )
    with pytest.raises(ValidationError):
        ResumePresentation.model_validate(
            {
                "template_id": "professional",
                "style_options": {"style_revision": "user-style"},
            }
        )
    with pytest.raises(ValidationError):
        ResumePresentation.model_validate(
            {
                "template_id": "professional",
                "style_options": {
                    "style_revision": "style-v2",
                    "accent_color": "#ff00ff",
                },
            }
        )


@pytest.mark.parametrize("template", ["professional", "compact", "student"])
def test_sparse_styles_do_not_activate_unspecified_values(template):
    presentation = ResumePresentation.model_validate({
        "template_id": template,
        "style_options": {"style_revision": "style-v2", "accent_color": "navy", "font_family": None},
    })
    assert presentation.model_dump(mode="json") == {
        "template_id": template,
        "style_options": {"style_revision": "style-v2", "accent_color": "navy"},
    }
    assert presentation.style_options.font_family is None
    assert presentation.style_options.density is None
    assert presentation.style_options.margin is None
    assert presentation.style_options.heading_style is None
    assert presentation.style_options.contact_icons is None
    assert presentation.style_options.header_alignment is None
    assert presentation.style_options.font_size is None
    assert ResumePresentation.model_validate(presentation.model_dump()) == presentation


@pytest.mark.parametrize("accent", ["slate", "forest"])
@pytest.mark.parametrize("alignment", ["center", "left"])
@pytest.mark.parametrize("font_size", ["small", "medium", "large", 8.5, 9, 9.5, 10.5, 11.5, 12.5, 13])
def test_extended_style_v2_overrides_validate_and_serialize(accent, alignment, font_size):
    presentation = ResumePresentation.model_validate({
        "template_id": "student",
        "style_options": {
            "style_revision": "style-v2",
            "accent_color": accent,
            "header_alignment": alignment,
            "font_size": font_size,
        },
    })
    assert presentation.model_dump(mode="json") == {
        "template_id": "student",
        "style_options": {
            "style_revision": "style-v2",
            "accent_color": accent,
            "header_alignment": alignment,
            "font_size": font_size,
        },
    }


@pytest.mark.parametrize("margin", ["narrow", "standard", 0.4, 0.55, 0.85])
def test_custom_numeric_margins_validate_and_serialize(margin):
    presentation = ResumePresentation.model_validate({
        "template_id": "professional",
        "style_options": {"style_revision": "style-v2", "margin": margin},
    })
    assert presentation.model_dump(mode="json") == {
        "template_id": "professional",
        "style_options": {"style_revision": "style-v2", "margin": margin},
    }


@pytest.mark.parametrize("styles", [
    {"style_revision": "style-v2", "font_family": "Comic Sans"},
    {"style_revision": "style-v2", "margin": "0.1in"},
    {"style_revision": "style-v2", "margin": 0.35},
    {"style_revision": "style-v2", "margin": 0.52},
    {"style_revision": "style-v2", "margin": 0.9},
    {"style_revision": "style-v2", "margin": True},
    {"style_revision": "style-v2", "accent_color": "#ffffff"},
    {"style_revision": "style-v2", "header_alignment": "right"},
    {"style_revision": "style-v2", "font_size": "14pt"},
    {"style_revision": "style-v2", "font_size": 8},
    {"style_revision": "style-v2", "font_size": 10.3},
    {"style_revision": "style-v2", "font_size": 13.5},
    {"style_revision": "style-v2", "font_size": True},
    {"style_revision": "style-v1", "header_alignment": "left"},
    {"style_revision": "style-v1", "font_size": "small"},
    {"style_revision": "style-v2", "latex_source": r"\input{custom.tex}"},
    {"style_revision": "style-v1", "font_family": None},
    {"style_revision": "style-v2", "unexpected": True},
])
def test_style_overrides_remain_a_strict_bounded_contract(styles):
    with pytest.raises(ValidationError):
        ResumePresentation.model_validate({"template_id": "professional", "style_options": styles})


def test_new_resume_defaults_always_produce_v2_and_preserve_content():
    document = StructuredResume.model_validate(_resume_payload())

    defaults = new_resume_document_defaults(document)

    assert defaults.document.schema_version == "2"
    assert defaults.document.contact == document.contact
    assert defaults.document.experience == document.experience
    assert defaults.presentation.template_id == "professional"
    assert defaults.template_version == "standard-v2"


def test_legacy_schema_version_one_is_rejected():
    payload = _resume_payload()
    payload["schema_version"] = "1"

    with pytest.raises(ValidationError):
        StructuredResume.model_validate(payload)


@pytest.mark.parametrize(
    ("mutation", "message"),
    [
        (lambda payload: payload["section_layout"].pop(), "every built-in section"),
        (
            lambda payload: payload["section_layout"].append(payload["section_layout"][0]),
            "duplicate IDs",
        ),
        (lambda payload: payload["custom_sections"].clear(), "must match custom_sections"),
    ],
)
def test_flexible_resume_rejects_inconsistent_layout(mutation, message):
    payload = _flexible_resume_payload()
    mutation(payload)

    with pytest.raises(ValidationError, match=message):
        StructuredResume.model_validate(payload)


def test_custom_section_entries_require_meaningful_content():
    payload = _flexible_resume_payload()
    payload["custom_sections"][0]["entries"] = [
        {"id": "certification-1", "start_date": "2026", "links": [], "bullets": []}
    ]

    with pytest.raises(ValidationError, match="meaningful content"):
        StructuredResume.model_validate(payload)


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