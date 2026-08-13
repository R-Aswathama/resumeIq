"""Style-matrix validation helpers."""
import pytest

from scripts.compile_style_matrix import (
    _canonical_text,
    _compile_timeout_seconds,
    _expected_font_marker,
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
