"""Style-matrix validation helpers."""
import pytest

from scripts.compile_style_matrix import (
    _canonical_text,
    _compile_timeout_seconds,
    _expected_font_marker,
    _smoke_manifest,
    _warm,
)


def test_canonical_text_tolerates_pdf_word_boundary_artifacts():
    extracted = "Synthetic Flexible Candida te\nCertifica tions\nCampus Planner"

    assert _canonical_text("Synthetic Flexible Candidate") in _canonical_text(extracted)
    assert _canonical_text("Certifications") in _canonical_text(extracted)
    assert _canonical_text("Campus Planner") in _canonical_text(extracted)


def test_canonical_text_still_detects_missing_or_reordered_characters():
    extracted = _canonical_text("Synthetic Candidate")

    assert _canonical_text("Synthetic Flexible Candidate") not in extracted
    assert _canonical_text("Candidate Synthetic") not in extracted


@pytest.mark.parametrize(
    ("combination_id", "expected"),
    [
        ("lato-balanced-standard-ruled-black-icons", "Lato"),
        ("source-sans-compact-narrow-clean-navy-plain-contact", "SourceSansPro"),
        ("libertinus-spacious-standard-ruled-teal-icons", "Libertinus"),
    ],
)
def test_expected_font_marker_is_derived_from_owned_combination(combination_id, expected):
    assert _expected_font_marker(combination_id) == expected


def test_expected_font_marker_rejects_unknown_font():
    with pytest.raises(ValueError, match="Unknown font"):
        _expected_font_marker("custom-balanced-standard-ruled-black-icons")


@pytest.mark.parametrize(
    ("configured", "expected"),
    [
        (None, 120),
        ("5", 30),
        ("180", 180),
        ("900", 300),
    ],
)
def test_compile_timeout_is_bounded(monkeypatch, configured, expected):
    if configured is None:
        monkeypatch.delenv("STYLE_MATRIX_TIMEOUT_SECONDS", raising=False)
    else:
        monkeypatch.setenv("STYLE_MATRIX_TIMEOUT_SECONDS", configured)

    assert _compile_timeout_seconds() == expected


def test_smoke_manifest_selects_every_template_and_font_pair():
    manifest = [
        {
            "template_id": template_id,
            "combination_id": f"{font}-balanced-standard-ruled-black-icons",
            "source": f"{template_id}/{font}/resume.tex",
        }
        for template_id in ("professional", "compact", "student")
        for font in ("lato", "source-sans", "libertinus")
    ]
    manifest.append(
        {
            "template_id": "professional",
            "combination_id": "lato-spacious-narrow-clean-teal-plain-contact",
            "source": "professional/extra/resume.tex",
        }
    )

    selected = _smoke_manifest(manifest)

    assert len(selected) == 9
    assert {
        (item["template_id"], str(item["combination_id"]).split("-balanced", 1)[0])
        for item in selected
    } == {
        (template_id, font)
        for template_id in ("professional", "compact", "student")
        for font in ("lato", "source-sans", "libertinus")
    }


def test_warm_compiles_every_custom_font_size_against_real_resume_fixture(monkeypatch, tmp_path):
    import scripts.compile_style_matrix as csm

    compiled_sources = []
    monkeypatch.setattr(csm, "OUTPUT_ROOT", tmp_path)
    monkeypatch.setattr(csm, "_remove_outputs", lambda: None)

    def fake_compile(source, *, only_cached):
        assert only_cached is False
        compiled_sources.append((source.name, source.read_text(encoding="utf-8") if source.is_file() else ""))

    monkeypatch.setattr(csm, "_compile", fake_compile)

    manifest = [
        {
            "template_id": template_id,
            "combination_id": f"{font}-balanced-standard-ruled-black-icons",
            "source": f"{template_id}/{font}/resume.tex",
        }
        for template_id in ("professional", "compact", "student")
        for font in ("lato", "source-sans", "libertinus")
    ]
    _warm(manifest)

    # 9 font/template pairs + 13 font_size warm builds (small, medium, large + 8.5..13.0 in 0.5pt steps)
    assert len(compiled_sources) == 22
    warm_tex = "\n".join(content for _, content in compiled_sources[9:])
    assert r"\usepackage{fix-cm}" in warm_tex
    assert r"\renewcommand\normalsize{\@setfontsize\normalsize{8.5pt}{10.2pt}}" in warm_tex
    assert r"\renewcommand\normalsize{\@setfontsize\normalsize{13pt}{15.6pt}}" in warm_tex
    assert "Synthetic Flexible Candidate" in warm_tex
