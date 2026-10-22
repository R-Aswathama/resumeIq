"""Fixed-template generation and injection-resistance tests."""
from __future__ import annotations

from itertools import product
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.latex import build_latex, escape_latex, format_latex_text
from app.schemas import RenderRequest, ResumePresentation, StructuredResume


FIXTURE_PATH = Path(__file__).resolve().parents[1] / "fixtures" / "student-resume.json"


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


def _flexible_document() -> dict:
    payload = _document()
    payload["schema_version"] = "2"
    payload["education"][0].update(
        {
            "gpa": "3.8/4.0",
            "honors": ["Dean's List"],
            "coursework": ["Distributed Systems"],
            "links": [],
        }
    )
    payload["projects"][0].update(
        {
            "subtitle": "Independent project",
            "location": "Remote",
            "start_date": "2025",
            "end_date": "Present",
        }
    )
    payload["custom_sections"] = [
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
    ]
    payload["section_layout"] = [
        {"section_id": "projects", "section_type": "projects", "title": "Selected Work"},
        {"section_id": "experience", "section_type": "experience", "title": "Experience"},
        {"section_id": "education", "section_type": "education", "title": "Education"},
        {"section_id": "custom-certifications", "section_type": "custom", "title": "Certifications"},
        {"section_id": "skills", "section_type": "skills", "title": "Skills"},
        {"section_id": "summary", "section_type": "summary", "title": "Profile"},
        {"section_id": "achievements", "section_type": "achievements", "title": "Achievements", "visible": False},
    ]
    return payload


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


@pytest.mark.parametrize("template_version", ["standard-v1", "standard-v2"])
def test_flexible_resume_renders_custom_order_titles_and_optional_fields(template_version):
    latex = build_latex(
        StructuredResume.model_validate(_flexible_document()),
        template_version,
    )

    positions = [
        latex.index(rf"\section{{{title}}}")
        for title in ("Selected Work", "Experience", "Education", "Certifications", "Skills", "Profile")
    ]
    assert positions == sorted(positions)
    assert r"\section{Achievements}" not in latex
    assert "Independent project" in latex
    assert "GPA: 3.8/4.0" in latex
    assert "Honors: Dean's List" in latex
    assert "Coursework: Distributed Systems" in latex
    assert "Azure Developer Associate" in latex
    assert "Validated cloud application development skills." in latex


def test_flexible_custom_section_text_cannot_inject_latex():
    payload = _flexible_document()
    custom_layout = next(
        item for item in payload["section_layout"] if item["section_type"] == "custom"
    )
    custom_layout["title"] = r"Certifications \input{/etc/passwd}"
    payload["custom_sections"][0]["entries"][0]["heading"] = r"Cloud & Security \write18{whoami}"

    latex = build_latex(StructuredResume.model_validate(payload), "standard-v2")

    assert r"\section{Certifications \textbackslash{}input\{/etc/passwd\}}" in latex
    assert r"Cloud \& Security \textbackslash{}write18\{whoami\}" in latex
    assert r"\input{/etc/passwd}" not in latex
    assert r"\write18{whoami}" not in latex


def test_flexible_custom_section_renders_entry_without_heading():
    payload = _flexible_document()
    payload["custom_sections"][0]["entries"].append(
        {
            "id": "certification-note-1",
            "description": "Additional credentials are available on request.",
            "links": [],
            "bullets": [],
        }
    )

    latex = build_latex(StructuredResume.model_validate(payload), "standard-v2")

    assert "Additional credentials are available on request." in latex
    assert "\\resumeSubHeadingListEnd\n\\resumeItemListStart" in latex


@pytest.mark.parametrize("template_version", ["standard-v1", "standard-v2"])
def test_experience_without_organization_uses_role_as_heading(template_version):
    payload = _document()
    payload["experience"][0].pop("organization")
    payload["experience"][0]["location"] = "Seattle, WA"

    latex = build_latex(StructuredResume.model_validate(payload), template_version)

    assert r"{\textnormal{\textit{\small Software Engineer}}}{2024 -- Present}" in latex
    assert r"{}{Seattle, WA}" not in latex
    assert r"{Seattle, WA}{}" in latex


@pytest.mark.parametrize("template_version", ["standard-v1", "standard-v2"])
def test_experience_without_organization_or_location_uses_one_row(template_version):
    payload = _document()
    payload["experience"][0].pop("organization")

    latex = build_latex(StructuredResume.model_validate(payload), template_version)
    experience = latex.split(r"\section{Experience}", 1)[1].split(r"\section{Projects}", 1)[0]

    assert r"\resumeSingleSubheading" in experience
    assert r"\resumeSubheading" not in experience
    assert r"{\textnormal{\textit{\small Software Engineer}}}{2024 -- Present}" in experience


@pytest.mark.parametrize("template_version", ["standard-v1", "standard-v2"])
def test_experience_title_can_be_bold_with_or_without_organization(template_version):
    grouped_payload = _document()
    grouped_payload["experience"][0].pop("organization")
    grouped_payload["experience"][0]["title_bold"] = True
    grouped = build_latex(StructuredResume.model_validate(grouped_payload), template_version)

    standard_payload = _document()
    standard_payload["experience"][0]["title_bold"] = True
    standard = build_latex(StructuredResume.model_validate(standard_payload), template_version)

    assert r"{\textup{\small Software Engineer}}{2024 -- Present}" in grouped
    assert r"{\textup{\textbf{Software Engineer}}}{2024 -- Present}" in standard


def test_template_versions_own_their_spacing_rules():
    document = StructuredResume.model_validate(_document())

    legacy = build_latex(document, "standard-v1")
    readable = build_latex(document, "standard-v2")

    assert r"\addtolength{\topmargin}{-0.75in}" in legacy
    assert r"\vspace{-3pt}\item" in legacy
    assert r"\item\small{#1\vspace{-3pt}}" in legacy
    assert r"\addtolength{\topmargin}{-0.65in}" in readable
    assert r"\addtolength{\textheight}{1.15in}" in readable
    assert r"\titlespacing*{\section}{0pt}{8pt}{4pt}" in readable
    assert r"\item\small{#1}" in readable
    assert r"\item\small{#1\vspace{-3pt}}" not in readable
    assert r"\resumeHeaderEndSpacing" in legacy
    assert r"\resumeHeaderEndSpacing" in readable


def test_explicit_professional_presentation_preserves_standard_v2_latex():
    document = StructuredResume.model_validate(_flexible_document())

    existing = build_latex(document, "standard-v2")
    explicit = build_latex(
        document,
        "standard-v2",
        ResumePresentation(template_id="professional"),
    )

    assert explicit == existing


@pytest.mark.parametrize(
    ("template_id", "template_version", "expected_marker"),
    [
        ("compact", "compact-v1", r"\documentclass[letterpaper,10pt]{article}"),
        ("student", "student-v1", r"\newcommand{\resumeStudentTemplate}{}"),
    ],
)
def test_template_families_select_application_owned_latex(
    template_id,
    template_version,
    expected_marker,
):
    document = StructuredResume.model_validate(_flexible_document())

    latex = build_latex(
        document,
        template_version,
        ResumePresentation(template_id=template_id),
    )

    assert expected_marker in latex
    assert "%%RESUME_HEADER%%" not in latex
    assert "%%RESUME_SECTIONS%%" not in latex


@pytest.mark.parametrize(
    ("template_id", "template_version"),
    [
        ("professional", "professional-style-v1"),
        ("compact", "compact-style-v1"),
        ("student", "student-style-v1"),
    ],
)
def test_every_bounded_style_combination_generates_owned_latex(template_id, template_version):
    document = StructuredResume.model_validate(_flexible_document())
    combinations = product(
        ("lato", "source-sans", "libertinus"),
        ("compact", "balanced", "spacious"),
        ("narrow", "standard"),
        ("ruled", "clean"),
        ("black", "navy", "teal"),
        (True, False),
    )
    rendered = 0

    for font_family, density, margin, heading_style, accent_color, contact_icons in combinations:
        presentation = ResumePresentation.model_validate(
            {
                "template_id": template_id,
                "style_options": {
                    "style_revision": "style-v1",
                    "font_family": font_family,
                    "density": density,
                    "margin": margin,
                    "heading_style": heading_style,
                    "accent_color": accent_color,
                    "contact_icons": contact_icons,
                },
            }
        )
        request = RenderRequest.model_validate(
            {
                "template_version": template_version,
                "presentation": presentation.model_dump(mode="json"),
                "document": _flexible_document(),
            }
        )
        latex = build_latex(request.document, request.template_version, request.presentation)

        assert "% ResumeIQ style-v1" in latex
        assert "%%RESUME_HEADER%%" not in latex
        assert "%%RESUME_SECTIONS%%" not in latex
        rendered += 1

    assert rendered == 216


@pytest.mark.parametrize(
    ("style_overrides", "expected"),
    [
        ({"font_family": "lato"}, r"\usepackage[default]{lato}"),
        ({"font_family": "source-sans"}, r"\usepackage[default]{sourcesanspro}"),
        ({"font_family": "libertinus"}, r"\usepackage{libertinus}"),
        ({"margin": "narrow"}, r"\usepackage[letterpaper,margin=0.48in]{geometry}"),
        ({"margin": "standard"}, r"\usepackage[letterpaper,margin=0.65in]{geometry}"),
        ({"density": "compact"}, r"\titlespacing*{\section}{0pt}{5pt}{2pt}"),
        ({"density": "spacious"}, r"\titlespacing*{\section}{0pt}{11pt}{6pt}"),
        ({"accent_color": "navy"}, r"\definecolor{ResumeAccent}{rgb}{0.122,0.227,0.373}"),
        ({"accent_color": "teal"}, r"\definecolor{ResumeAccent}{rgb}{0.059,0.384,0.400}"),
        ({"heading_style": "clean"}, r"\color{ResumeAccent}\bfseries"),
        ({"heading_style": "ruled"}, r"[\titleline{\color{ResumeAccent}\titlerule}]"),
    ],
)
def test_styled_latex_uses_only_selected_owned_fragments(style_overrides, expected):
    document = StructuredResume.model_validate(_flexible_document())
    style_options = {"style_revision": "style-v1", **style_overrides}
    presentation = ResumePresentation.model_validate(
        {"template_id": "professional", "style_options": style_options}
    )

    latex = build_latex(document, "professional-style-v1", presentation)

    assert expected in latex


def test_contact_icons_can_be_disabled_without_removing_contact_links():
    document = StructuredResume.model_validate(_flexible_document())
    presentation = ResumePresentation.model_validate(
        {
            "template_id": "professional",
            "style_options": {"style_revision": "style-v1", "contact_icons": False},
        }
    )

    latex = build_latex(document, "professional-style-v1", presentation)
    header_start = latex.index(r"\begin{center}")
    header = latex[header_start:latex.index(r"\section", header_start)]

    assert r"\faIcon" not in header
    assert r"\href{mailto:" in header
    assert r"\href{https://" in header


def test_styled_header_and_headings_use_the_selected_font_family():
    document = StructuredResume.model_validate(_flexible_document())
    presentation = ResumePresentation.model_validate(
        {
            "template_id": "professional",
            "style_options": {"style_revision": "style-v1", "font_family": "lato"},
        }
    )

    latex = build_latex(document, "professional-style-v1", presentation)
    header_start = latex.index(r"\begin{center}")
    header = latex[header_start:latex.index(r"\section", header_start)]
    style_preamble = latex[latex.index("% ResumeIQ style-v1"):latex.index(r"\begin{document}")]

    assert r"\Huge\bfseries" in header
    assert r"\scshape" not in style_preamble
    assert r"\color{ResumeAccent}\bfseries" in style_preamble


def test_student_fixture_renders_v2_in_configured_section_order():
    document = StructuredResume.model_validate_json(FIXTURE_PATH.read_text(encoding="utf-8"))

    latex = build_latex(document, "standard-v2")

    section_positions = [
        latex.index(rf"\section{{{section}}}")
        for section in ("Summary", "Education", "Experience", "Projects", "Skills", "Achievements")
    ]
    assert section_positions == sorted(section_positions)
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


def test_renderer_accepts_both_application_owned_templates():
    for template_version in ("standard-v1", "standard-v2"):
        request = RenderRequest.model_validate(
            {"template_version": template_version, "document": _document()}
        )
        assert request.template_version == template_version


@pytest.mark.parametrize(
    ("template_id", "template_version"),
    [
        ("professional", "standard-v2"),
        ("compact", "compact-v1"),
        ("student", "student-v1"),
    ],
)
def test_renderer_accepts_available_template_families(template_id, template_version):
    accepted = RenderRequest.model_validate(
        {
            "template_version": template_version,
            "presentation": {"template_id": template_id},
            "document": _flexible_document(),
        }
    )
    assert accepted.presentation.template_id == template_id
    assert "style_revision" not in accepted.presentation.model_dump(mode="json")["style_options"]

    with pytest.raises(ValidationError, match="require a presentation"):
        RenderRequest.model_validate(
            {
                "template_version": template_version,
                "document": _flexible_document(),
            }
        )

    with pytest.raises(ValidationError, match="unsupported resume presentation"):
        RenderRequest.model_validate(
            {
                "template_version": "standard-v2",
                "presentation": {
                    "template_id": template_id,
                    "style_options": {"density": "compact"},
                },
                "document": _flexible_document(),
            }
        )


@pytest.mark.parametrize(
    ("template_id", "template_version"),
    [
        ("professional", "professional-style-v1"),
        ("compact", "compact-style-v1"),
        ("student", "student-style-v1"),
    ],
)
def test_renderer_accepts_explicit_bounded_styles(template_id, template_version):
    request = RenderRequest.model_validate(
        {
            "template_version": template_version,
            "presentation": {
                "template_id": template_id,
                "style_options": {
                    "style_revision": "style-v1",
                    "font_family": "source-sans",
                    "density": "spacious",
                    "margin": "narrow",
                    "heading_style": "clean",
                    "accent_color": "navy",
                    "contact_icons": False,
                },
            },
            "document": _flexible_document(),
        }
    )

    assert request.template_version == template_version
    assert request.presentation.style_options.style_revision == "style-v1"
    assert request.presentation.model_dump(mode="json")["style_options"]["style_revision"] == "style-v1"


@pytest.mark.parametrize(
    ("template_id", "template_version"),
    [
        ("professional", "compact-v1"),
        ("compact", "student-v1"),
        ("student", "standard-v2"),
    ],
)
def test_renderer_rejects_mismatched_template_family_revision(
    template_id,
    template_version,
):
    with pytest.raises(ValidationError, match="unsupported resume presentation"):
        RenderRequest.model_validate(
            {
                "template_version": template_version,
                "presentation": {"template_id": template_id},
                "document": _flexible_document(),
            }
        )


def test_renderer_rejects_presentation_for_legacy_document():
    with pytest.raises(ValidationError, match="schema version 2"):
        RenderRequest.model_validate(
            {
                "template_version": "compact-v1",
                "presentation": {"template_id": "compact"},
                "document": _document(),
            }
        )


def test_renderer_rejects_non_http_links():
    payload = _document()
    payload["contact"]["links"][0]["url"] = "file:///etc/passwd"

    with pytest.raises(ValidationError):
        StructuredResume.model_validate(payload)


def test_flexible_section_without_title_omits_section_heading():
    payload = _flexible_document()
    for item in payload["section_layout"]:
        if item["section_id"] == "summary":
            item["title"] = ""
    latex = build_latex(StructuredResume.model_validate(payload))
    assert r"\section{Summary}" not in latex
    assert r"\section{}" not in latex
    assert payload["summary"] in latex
    assert r"\titleline{\color{black}\titlerule}" in latex


def test_flexible_section_without_title_all_sections_omits_headings():
    payload = _flexible_document()
    for item in payload["section_layout"]:
        item["title"] = ""
    latex = build_latex(StructuredResume.model_validate(payload))
    assert r"\section{" not in latex
    assert payload["summary"] in latex


def test_format_latex_text_markdown_bold_italic_and_combined():
    assert format_latex_text("**bold text**") == r"\textbf{bold text}"
    assert format_latex_text("*italic text*") == r"\textit{italic text}"
    assert format_latex_text("***bold and italic***") == r"\textbf{\textit{bold and italic}}"
    assert (
        format_latex_text("Built **service** with *high availability*")
        == r"Built \textbf{service} with \textit{high availability}"
    )


def test_format_latex_text_preserves_unpaired_stars_and_math():
    assert format_latex_text("Calculated 4 * 2 = 8") == "Calculated 4 * 2 = 8"
    assert format_latex_text("* single star leading") == "* single star leading"
    assert format_latex_text("trailing star *") == "trailing star *"
    assert format_latex_text("***unmatched**") == "***unmatched**"
    assert format_latex_text("**unmatched*") == "**unmatched*"


def test_format_latex_text_prevents_latex_injection():
    injected = r"**\input{/etc/passwd} & $5M #1_{test} % \write18{whoami}**"
    formatted = format_latex_text(injected)
    assert r"\textbackslash{}input\{/etc/passwd\}" in formatted
    assert r"\textbackslash{}write18\{whoami\}" in formatted
    assert r"\$5M" in formatted
    assert r"\#1\_\{test\}" in formatted
    assert r"\%" in formatted
    assert r"\input{" not in formatted
    assert r"\write18{" not in formatted
    assert formatted.startswith(r"\textbf{")
    assert formatted.endswith("}")


def test_build_latex_renders_markdown_in_resume_sections():
    payload = _document()
    payload["summary"] = "Experienced engineer with **10+ years** in *cloud architectures*."
    payload["experience"][0]["bullets"][0]["text"] = (
        "Built a *shared-memory architecture* using **LangChain** and Mem0."
    )
    payload["projects"][0]["subtitle"] = "**Open Source** *Distributed System*"
    payload["projects"][0]["bullets"][0]["text"] = "Analyzed **41K usage records** with *zero latency*."
    payload["achievements"][0]["text"] = "Received **Gold Award** for *outstanding contribution*."

    latex = build_latex(StructuredResume.model_validate(payload))

    assert r"\textbf{10+ years}" in latex
    assert r"\textit{cloud architectures}" in latex
    assert r"\textit{shared-memory architecture}" in latex
    assert r"\textbf{LangChain}" in latex
    assert r"\textbf{Open Source}" in latex
    assert r"\textit{Distributed System}" in latex
    assert r"\textbf{41K usage records}" in latex
    assert r"\textit{zero latency}" in latex
    assert r"\textbf{Gold Award}" in latex
    assert r"\textit{outstanding contribution}" in latex


