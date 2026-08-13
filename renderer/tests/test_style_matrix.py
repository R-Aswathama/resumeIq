"""Style-matrix validation helpers."""
from scripts.compile_style_matrix import _canonical_text


def test_canonical_text_tolerates_pdf_word_boundary_artifacts():
    extracted = "Synthetic Flexible Candida te\nCertifica tions\nCampus Planner"

    assert _canonical_text("Synthetic Flexible Candidate") in _canonical_text(extracted)
    assert _canonical_text("Certifications") in _canonical_text(extracted)
    assert _canonical_text("Campus Planner") in _canonical_text(extracted)


def test_canonical_text_still_detects_missing_or_reordered_characters():
    extracted = _canonical_text("Synthetic Candidate")

    assert _canonical_text("Synthetic Flexible Candidate") not in extracted
    assert _canonical_text("Candidate Synthetic") not in extracted
