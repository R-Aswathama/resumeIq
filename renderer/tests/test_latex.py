"""Fixed-template generation and injection-resistance tests."""
from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.latex import build_latex, escape_latex
from app.schemas import RenderRequest, StructuredResume


def _document() -> dict:
    return {
        "contact": {
            "full_name": "Jane Doe",
            "email": "jane@example.com",
            "phone": "+1 555 0100",
            "location": "Seattle, WA",
            "links": [
                {
                    "id": "github-1",
                    "label": "GitHub",
                    "url": "https://github.com/jane_doe",
                }
            ],
        },
        "summary": "Engineer focused on secure systems.",
        "education": [
            {
                "id": "education-1",
                "institution": "Example University",
                "credential": "B.S. Computer Science",
                "location": "Seattle, WA",
                "end_date": "2024",
            }
        ],
        "experience": [
            {
                "id": "experience-1",
                "organization": "Example Corp",
                "title": "Software Engineer",
                "start_date": "2024",
                "end_date": "Present",
                "bullets": [
                    {
                        "id": "experience-1-bullet-1",
                        "text": "Built owner-scoped APIs with 99.9% availability.",
                    }
                ],
            }
        ],
        "projects": [
            {
                "id": "project-1",
                "name": "ResumeIQ",
                "technologies": ["Python", "React"],
                "bullets": [
                    {"id": "project-1-bullet-1", "text": "Added revocable report sharing."}
                ],
            }
        ],
        "achievements": [
            {"id": "achievement-1", "text": "Placed first in a security hackathon."}
        ],
        "skills": [
            {"id": "skills-1", "label": "Languages", "skills": ["Python", "C#"]}
        ],
    }


def test_escape_latex_covers_every_control_character():
    escaped = escape_latex("\\ $ & % # _ { } ^ ~")

    assert escaped == (
        r"\textbackslash{} \$ \& \% \# \_ \{ \} "
        r"\textasciicircum{} \textasciitilde{}"
    )


def test_fixed_template_renders_every_supported_section():
    latex = build_latex(StructuredResume.model_validate(_document()))

    for section in ("Summary", "Education", "Experience", "Projects", "Achievements", "Skills"):
        assert rf"\section{{{section}}}" in latex
    assert "Jane Doe" in latex
    assert "Rahul Sharma" not in latex
    assert "%%RESUME_HEADER%%" not in latex
    assert "%%RESUME_SECTIONS%%" not in latex


def test_name_only_resume_renders_without_empty_sections():
    latex = build_latex(
        StructuredResume.model_validate(
            {"contact": {"full_name": "New Candidate"}}
        )
    )

    assert "New Candidate" in latex
    assert "%%RESUME_HEADER%%" not in latex
    assert "%%RESUME_SECTIONS%%" not in latex
    assert "\\section{" not in latex


def test_user_text_is_plain_text_not_latex_commands():
    payload = _document()
    payload["contact"]["full_name"] = r"Jane \input{/etc/passwd} \write18{whoami}"
    payload["experience"][0]["bullets"][0]["text"] = r"100% & $5M #1_{test}"

    latex = build_latex(StructuredResume.model_validate(payload))

    assert r"Jane \textbackslash{}input\{/etc/passwd\}" in latex
    assert r"\textbackslash{}write18\{whoami\}" in latex
    assert r"100\% \& \$5M \#1\_\{test\}" in latex
    assert r"\input{/etc/passwd}" not in latex
    assert r"\write18{whoami}" not in latex


def test_renderer_rejects_unknown_template_or_raw_latex():
    with pytest.raises(ValidationError):
        RenderRequest.model_validate(
            {
                "template_version": "user-template",
                "document": _document(),
                "latex_source": r"\input{/etc/passwd}",
            }
        )


def test_renderer_rejects_non_http_links():
    payload = _document()
    payload["contact"]["links"][0]["url"] = "file:///etc/passwd"

    with pytest.raises(ValidationError):
        StructuredResume.model_validate(payload)
