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
LEGACY_HASHES = {
    "professional/default": "cf921ae55ea74984539910496a2169bb37d1b252c40f99bfeb3a2b939037c222",
    "professional/style-v1": "a48823668cc7e269fdd6b7b276af2503aff89cd76451cfb473fa77ef4bb48be7",
    "professional/custom-v1": "2024508a1f4ae8603f56142b58cb99948daf6811361da99ba14297d1b207ce63",
    "compact/default": "d08f8c48d2e4f94a0c030421104d9f0273fdeec2bcbe704b82eef4eac0e3bd36",
    "compact/style-v1": "d590d3bfe02744627677decfe873fae574ad10e805e3fd60baefc0efb76f4a9e",
    "compact/custom-v1": "1daef75c57e8c0b4427e3662f8992347cf22d4df97971e1dab339a1f0fb0b405",
    "student/default": "ce250e39054db8c5e1a0e7d0e761fc7f69e5436b9bc8e3b3bfbcc1a72e3c5265",
    "student/style-v1": "3fd2a052f3c9c314fdd772ae9454c5a25bd6cd3c292824e0ea0e9febd896b655",
    "student/custom-v1": "c8aa521b9c89274b3c4c76f996bb249ce0238edffd5569afddc2c6cdb825892e",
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


@pytest.mark.parametrize("key,expected", LEGACY_HASHES.items())
def test_previous_versions_remain_byte_for_byte_unchanged(key, expected):
    template, revision = key.split("/")
    styles = {} if revision == "default" else {"style_revision": "style-v1"}
    if revision == "custom-v1":
        styles.update(
            font_family="source-sans", density="spacious", margin="narrow",
            heading_style="clean", accent_color="navy", contact_icons=False,
        )
    output = build_latex(
        StructuredResume.model_validate_json(FIXTURE.read_text()),
        VERSIONS[template] if revision == "default" else f"{template}-style-v1",
        ResumePresentation(template_id=template, style_options=styles),
    )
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
])
def test_accent_changes_only_color_preserving_font_margins_spacing_and_name(template, accent, rgb):
    face = r"\bfseries" if template == "student" else r"\scshape"
    size = r"\normalsize" if template == "compact" else r"\large"
    expected = "\n".join((
        rf"\definecolor{{ResumeAccent}}{{rgb}}{{{rgb}}}",
        r"\hypersetup{colorlinks=true,urlcolor=ResumeAccent,linkcolor=ResumeAccent}",
        r"\titleformat{\section}{",
        f"  \\color{{ResumeAccent}}{face}\\raggedright{size}",
        r"}{}{0em}{}[\color{ResumeAccent}\titlerule]",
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
@pytest.mark.parametrize("margin,inches", [("narrow", "0.48"), ("standard", "0.65")])
def test_margins_do_not_change_other_settings(template, margin, inches):
    fragment = rf"\usepackage[letterpaper,margin={inches}in]{{geometry}}"
    assert render(template, margin=margin) == baseline(template).replace(
        r"\begin{document}", fragment + "\n\n" + r"\begin{document}", 1,
    )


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
    ("compact-style-v1", "style-v2", "compact"),
    ("compact-style-v2", "style-v1", "compact"),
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

    assert len(seen) == 54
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
