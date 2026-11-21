"""Independent overrides must not activate unrelated template changes."""
from hashlib import sha256
from itertools import product
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.latex import build_latex
from app.schemas import RenderRequest, ResumePresentation, StructuredResume


VERSIONS = {
    "professional": "standard-v2",
    "compact": "compact-v1",
    "student": "student-v1",
}
FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "flexible-resume.json"
BASELINE_HASHES = {
    "professional": "30a1e052010b50e43a449a8625700d8e6ea6f6c7e4cb726a574e370d9321bb6c",
    "compact": "5c9196dea9734228369335fe01763ee00832e4a81314d18586276d551ee29c8e",
    "student": "63f0b2fb7ddc66c9b69a8befff06c5b96cafa7a9e63621d097df961b38e1954e",
}
FIELDS = ("font_family", "density", "margin", "heading_style", "accent_color", "contact_icons")
OPTIONS = (
    (None, "lato", "source-sans", "libertinus"),
    (None, "compact", "balanced", "spacious"),
    (None, "narrow", "standard"),
    (None, "ruled", "clean"),
    (None, "black", "navy", "teal"),
    (None, True, False),
)


def render(template_id, **overrides):
    request = RenderRequest.model_validate({
        "template_version": f"{template_id}-style-v2",
        "document": StructuredResume.model_validate_json(FIXTURE.read_text()),
        "presentation": {
            "template_id": template_id,
            "style_options": {"style_revision": "style-v2", **overrides},
        },
    })
    return build_latex(request.document, request.template_version, request.presentation)


def baseline(template_id):
    return build_latex(
        StructuredResume.model_validate_json(FIXTURE.read_text()),
        VERSIONS[template_id],
        ResumePresentation(template_id=template_id),
    )


@pytest.mark.parametrize("template,expected", BASELINE_HASHES.items())
def test_default_layouts_remain_byte_for_byte_unchanged(template, expected):
    output = baseline(template)
    assert sha256(output.encode()).hexdigest() == expected


@pytest.mark.parametrize("template", VERSIONS)
def test_empty_or_null_overrides_render_the_exact_layout_default(template):
    assert render(template) == baseline(template)
    assert render(template, **dict.fromkeys(FIELDS)) == baseline(template)


@pytest.mark.parametrize("template", VERSIONS)
@pytest.mark.parametrize("accent,rgb", [
    ("black", "0,0,0"),
    ("navy", "0.122,0.227,0.373"),
    ("teal", "0.059,0.384,0.400"),
    ("slate", "0.278,0.333,0.412"),
    ("forest", "0.106,0.349,0.227"),
])
def test_accent_changes_only_color_preserving_font_margins_spacing_and_name(template, accent, rgb):
    face = r"\bfseries" if template == "student" else r"\scshape"
    size = r"\normalsize" if template == "compact" else r"\large"
    expected = "\n".join((
        rf"\definecolor{{ResumeAccent}}{{rgb}}{{{rgb}}}",
        r"\hypersetup{colorlinks=true,urlcolor=ResumeAccent,linkcolor=ResumeAccent}",
        r"\titleformat{\section}{",
        f"  \\color{{ResumeAccent}}{face}\\raggedright{size}",
        r"}{}{0em}{}[\titleline{\color{ResumeAccent}\titlerule}]",
    ))
    assert render(template, accent_color=accent) == baseline(template).replace(
        r"\begin{document}", expected + "\n\n" + r"\begin{document}", 1,
    )


@pytest.mark.parametrize("template", VERSIONS)
@pytest.mark.parametrize("font,fragment", [
    ("lato", r"\usepackage[default]{lato}"),
    ("source-sans", "\\usepackage[default]{sourcesanspro}\n\\renewcommand{\\familydefault}{\\sfdefault}"),
    ("libertinus", r"\usepackage{libertinus}"),
])
def test_font_only_replaces_the_font_family(template, font, fragment):
    assert render(template, font_family=font) == baseline(template).replace(
        r"\begin{document}", fragment + "\n\n" + r"\begin{document}", 1,
    )


@pytest.mark.parametrize("template", VERSIONS)
@pytest.mark.parametrize("margin,inches", [
    ("narrow", "0.48"),
    ("standard", "0.65"),
    (0.4, "0.4"),
    (0.55, "0.55"),
    (0.85, "0.85"),
])
def test_margins_do_not_change_other_settings(template, margin, inches):
    fragment = rf"\usepackage[letterpaper,margin={inches}in]{{geometry}}"
    assert render(template, margin=margin) == baseline(template).replace(
        r"\begin{document}", fragment + "\n\n" + r"\begin{document}", 1,
    )


@pytest.mark.parametrize("invalid_margin", [0.35, 0.9, 0.52, True, False, "0.5in", "wide"])
def test_custom_margin_rejects_out_of_range_or_invalid_values(invalid_margin):
    with pytest.raises(ValidationError):
        ResumePresentation.model_validate({
            "template_id": "professional",
            "style_options": {"style_revision": "style-v2", "margin": invalid_margin},
        })


@pytest.mark.parametrize("template", VERSIONS)
@pytest.mark.parametrize("density", ["compact", "balanced", "spacious"])
def test_spacing_keeps_header_font_margins_and_heading_treatment(template, density):
    before = baseline(template)
    after = render(template, density=density)
    assert after.split(r"\begin{document}", 1)[1] == before.split(r"\begin{document}", 1)[1]
    extra = after.split(r"\begin{document}", 1)[0].removeprefix(before.split(r"\begin{document}", 1)[0])
    assert r"\titlespacing" in extra
    assert r"\titleformat" not in extra
    assert r"\usepackage" not in extra
    assert r"\hypersetup" not in extra


@pytest.mark.parametrize("template", VERSIONS)
def test_heading_and_icons_remain_independent_of_all_other_settings(template):
    before = baseline(template)
    clean = render(template, heading_style="clean")
    face = r"\bfseries" if template == "student" else r"\scshape"
    size = r"\normalsize" if template == "compact" else r"\large"
    expected = "\\titleformat{\\section}{\n" + f"  {face}\\raggedright{size}" + "\n}{}{0em}{}"
    assert clean == before.replace(r"\begin{document}", expected + "\n\n" + r"\begin{document}", 1)
    assert render(template, contact_icons=True) == before
    hidden = render(template, contact_icons=False)
    assert hidden.split(r"\begin{document}", 1)[0] == before.split(r"\begin{document}", 1)[0]
    assert hidden.split(r"\section{", 1)[1] == before.split(r"\section{", 1)[1]
    assert r"\Huge \scshape" in hidden
    assert r"\faIcon" not in hidden.split(r"\section{", 1)[0]


@pytest.mark.parametrize("template", VERSIONS)
def test_header_alignment_changes_only_header_environment(template):
    before = baseline(template)
    assert render(template, header_alignment="center") == before
    left = render(template, header_alignment="left")
    assert left.split(r"\begin{document}", 1)[0] == before.split(r"\begin{document}", 1)[0]
    assert left.split(r"\section{", 1)[1] == before.split(r"\section{", 1)[1]
    header_block = left.split(r"\begin{document}", 1)[1].split(r"\section{", 1)[0]
    assert r"\begin{flushleft}" in header_block
    assert r"\end{flushleft}\resumeHeaderEndSpacing" in header_block
    assert r"\begin{center}" not in header_block


@pytest.mark.parametrize("template", VERSIONS)
@pytest.mark.parametrize("font_size,expected_pt", [
    ("small", "10pt"),
    ("medium", "11pt"),
    ("large", "12pt"),
    (10, "10pt"),
    (11, "11pt"),
    (12, "12pt"),
])
def test_font_size_changes_only_documentclass_point_size(template, font_size, expected_pt):
    before = baseline(template)
    after = render(template, font_size=font_size)
    assert after.startswith(rf"\documentclass[letterpaper,{expected_pt}]{{article}}")
    assert after.split("\n", 1)[1] == before.split("\n", 1)[1]


@pytest.mark.parametrize("template", VERSIONS)
@pytest.mark.parametrize("font_size,expected_class_pt,expected_norm", [
    (8.5, "10pt", "{8.5pt}{10.2pt}"),
    (9.5, "10pt", "{9.5pt}{11.4pt}"),
    (10.5, "10pt", "{10.5pt}{12.6pt}"),
    (11.5, "11pt", "{11.5pt}{13.8pt}"),
    (12.5, "12pt", "{12.5pt}{15pt}"),
    (13, "12pt", "{13pt}{15.6pt}"),
])
def test_custom_numeric_font_size_emits_bounded_fontsize_preamble(template, font_size, expected_class_pt, expected_norm):
    after = render(template, font_size=font_size)
    assert after.startswith(rf"\documentclass[letterpaper,{expected_class_pt}]{{article}}")
    assert rf"\renewcommand\normalsize{{\@setfontsize\normalsize{expected_norm}}}" in after
    assert r"\AtBeginDocument{\normalsize}" in after
    assert r"\usepackage{fix-cm}" not in after


@pytest.mark.parametrize("invalid_size", [8, 8.2, 10.25, 13.5, 14, True, False, "10pt", "14pt"])
def test_custom_font_size_rejects_out_of_range_or_invalid_values(invalid_size):
    with pytest.raises(ValidationError):
        ResumePresentation.model_validate({
            "template_id": "professional",
            "style_options": {"style_revision": "style-v2", "font_size": invalid_size},
        })


@pytest.mark.parametrize("template", VERSIONS)
def test_null_extended_style_overrides_keep_exact_layout_default(template):
    assert render(template, header_alignment=None, font_size=None) == baseline(template)


def test_all_bounded_inheritance_combinations_validate_and_generate():
    document = StructuredResume.model_validate_json(FIXTURE.read_text())
    count = 0
    for template in VERSIONS:
        for values in product(*OPTIONS):
            selected = {field: value for field, value in zip(FIELDS, values) if value is not None}
            request = RenderRequest.model_validate({
                "template_version": f"{template}-style-v2",
                "presentation": {"template_id": template, "style_options": {"style_revision": "style-v2", **selected}},
                "document": document,
            })
            assert request.presentation.style_options.model_dump() == {"style_revision": "style-v2", **selected}
            output = build_latex(document, request.template_version, request.presentation)
            assert "Synthetic Flexible Candidate" in output
            assert "Cloud Developer Certification" in output
            count += 1
    assert count == 5184


@pytest.mark.parametrize("version,revision,template", [
    ("standard-v2", "style-v2", "professional"),
    ("student-style-v2", "style-v2", "professional"),
])
def test_style_revision_must_match_template_version(version, revision, template):
    with pytest.raises(ValidationError, match="unsupported resume presentation"):
        RenderRequest.model_validate({
            "document": StructuredResume.model_validate_json(FIXTURE.read_text()),
            "template_version": version,
            "presentation": {"template_id": template, "style_options": {"style_revision": revision}},
        })


def test_legacy_style_v1_is_rejected():
    with pytest.raises(ValidationError):
        RenderRequest.model_validate({
            "document": StructuredResume.model_validate_json(FIXTURE.read_text()),
            "template_version": "compact-style-v2",
            "presentation": {"template_id": "compact", "style_options": {"style_revision": "style-v1"}},
        })


def test_pdf_validation_gate_covers_inheritance_and_every_single_override(monkeypatch):
    from types import SimpleNamespace
    from scripts import validate_style_inheritance as validation

    seen = []
    text = "\n".join(validation.REQUIRED_TEXT)

    class Page:
        mediabox = [0, 0, 612, 792]

        def extract_text(self, visitor_text=None):
            if visitor_text is not None:
                visitor_text(text, [1, 0, 0, 1, 0, 0], [1, 0, 0, 1, 54, 700], {"/BaseFont": "/CMR10"}, 10)
            return text

    def fake_render(document, version, presentation):
        seen.append((version, presentation.style_options.model_dump()))
        return SimpleNamespace(content=b"%PDF-test")

    monkeypatch.setattr(validation, "render_pdf", fake_render)
    monkeypatch.setattr(validation, "PdfReader", lambda _: SimpleNamespace(pages=[Page()]))
    monkeypatch.setattr(validation, "_embedded_font_names", lambda _: set(validation.EXPECTED_FONT_MARKERS.values()))
    validation.main()

    assert len(seen) == 99
    for template in VERSIONS:
        for field, values in validation.OVERRIDE_OPTIONS.items():
            for value in values:
                assert (f"{template}-style-v2", {"style_revision": "style-v2", field: value}) in seen


def test_pdf_layout_comparison_detects_geometry_and_type_changes():
    from types import SimpleNamespace
    from scripts.validate_style_inheritance import text_layout

    class Page:
        mediabox = [0, 0, 612, 792]

        def __init__(self, x=54, size=10, font="/CMR10"):
            self.x, self.size, self.font = x, size, font

        def extract_text(self, visitor_text):
            visitor_text("Resume text", [1, 0, 0, 1, 0, 0], [1, 0, 0, 1, self.x, 700], {"/BaseFont": self.font}, self.size)

    original = text_layout(SimpleNamespace(pages=[Page()]))
    for page in (Page(x=60), Page(size=11), Page(font="/Lato-Regular")):
        assert text_layout(SimpleNamespace(pages=[page])) != original
