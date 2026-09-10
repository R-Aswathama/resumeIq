"""Keep shipped gallery samples tied to their real templates and synthetic fixture."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import struct

from pypdf import PdfReader
import pytest

from app.latex import build_latex
from app.schemas import ResumePresentation, StructuredResume
from scripts.generate_template_previews import FIXTURE, IMAGE_HEIGHT, IMAGE_WIDTH, TEMPLATE_VERSIONS
from scripts.compile_style_matrix import _canonical_text


ASSETS = Path(__file__).resolve().parents[2] / "frontend" / "src" / "assets" / "resume-presets"


@pytest.mark.parametrize("template_id", TEMPLATE_VERSIONS)
def test_template_sample_assets_match_current_sources_and_preserve_real_pdf_text(template_id):
    manifest = json.loads((ASSETS / "manifest.json").read_text())
    assert manifest["fixture_sha256"] == sha256(FIXTURE.read_bytes()).hexdigest()
    metadata = manifest["templates"][template_id]
    document = StructuredResume.model_validate_json(FIXTURE.read_bytes())
    latex = build_latex(document, TEMPLATE_VERSIONS[template_id], ResumePresentation(template_id=template_id))
    assert metadata["latex_sha256"] == sha256(latex.encode()).hexdigest()
    assert metadata["template_version"] == TEMPLATE_VERSIONS[template_id]

    image = (ASSETS / f"{template_id}.png").read_bytes()
    pdf = (ASSETS / f"{template_id}.pdf").read_bytes()
    assert image.startswith(b"\x89PNG\r\n\x1a\n")
    assert struct.unpack(">II", image[16:24]) == (IMAGE_WIDTH, IMAGE_HEIGHT)
    assert (metadata["width"], metadata["height"]) == (IMAGE_WIDTH, IMAGE_HEIGHT)
    assert metadata["image_sha256"] == sha256(image).hexdigest()
    assert metadata["pdf_sha256"] == sha256(pdf).hexdigest()
    assert len(image) < 200_000
    reader = PdfReader(BytesIO(pdf))
    assert len(reader.pages) == metadata["pages"]
    assert 1 <= len(reader.pages) <= 2
    text = _canonical_text("\n".join(page.extract_text() or "" for page in reader.pages))
    for required in ("Synthetic Flexible Candidate", "Campus Planner", "Cloud Developer Certification"):
        assert _canonical_text(required) in text


def test_all_three_preset_images_are_distinct():
    images = [(ASSETS / f"{template_id}.png").read_bytes() for template_id in TEMPLATE_VERSIONS]
    assert len(set(images)) == 3
