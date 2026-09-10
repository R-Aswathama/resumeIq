"""Generate public preset samples from owned templates and synthetic content."""
from __future__ import annotations

import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile

from pypdf import PdfReader


RENDERER_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RENDERER_ROOT))

from app.compiler import render_pdf  # noqa: E402
from app.latex import build_latex  # noqa: E402
from app.schemas import ResumePresentation, StructuredResume  # noqa: E402
from scripts.compile_style_matrix import _canonical_text  # noqa: E402


FIXTURE = RENDERER_ROOT / "fixtures" / "flexible-resume.json"
DEFAULT_OUTPUT = RENDERER_ROOT.parent / "frontend" / "src" / "assets" / "resume-presets"
TEMPLATE_VERSIONS = {
    "professional": "standard-v2",
    "compact": "compact-v1",
    "student": "student-v1",
}
IMAGE_WIDTH = 816
IMAGE_HEIGHT = 1056


def generate(output: Path) -> None:
    fixture_bytes = FIXTURE.read_bytes()
    document = StructuredResume.model_validate_json(fixture_bytes)
    metadata = {}
    with tempfile.TemporaryDirectory(prefix="resumeiq-preset-samples-") as temporary:
        staging = Path(temporary)
        for template_id, version in TEMPLATE_VERSIONS.items():
            presentation = ResumePresentation(template_id=template_id)
            latex = build_latex(document, version, presentation)
            result = render_pdf(document, version, presentation)
            reader = PdfReader(BytesIO(result.content))
            text = "\n".join(page.extract_text() or "" for page in reader.pages)
            if _canonical_text("Synthetic Flexible Candidate") not in _canonical_text(text):
                raise RuntimeError(f"The {template_id} sample lost its selectable text.")
            pdf_path = staging / f"{template_id}.pdf"
            pdf_path.write_bytes(result.content)
            subprocess.run(
                [
                    "pdftoppm", "-f", "1", "-singlefile", "-png",
                    "-scale-to-x", str(IMAGE_WIDTH), "-scale-to-y", str(IMAGE_HEIGHT),
                    str(pdf_path), str(staging / template_id),
                ],
                check=True,
                capture_output=True,
                timeout=30,
            )
            image = (staging / f"{template_id}.png").read_bytes()
            if image[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", image[16:24]) != (IMAGE_WIDTH, IMAGE_HEIGHT):
                raise RuntimeError(f"The {template_id} preview has invalid image dimensions.")
            metadata[template_id] = {
                "template_version": version,
                "latex_sha256": sha256(latex.encode()).hexdigest(),
                "pdf_sha256": sha256(result.content).hexdigest(),
                "image_sha256": sha256(image).hexdigest(),
                "width": IMAGE_WIDTH,
                "height": IMAGE_HEIGHT,
                "pages": result.page_count,
            }
        output.mkdir(parents=True, exist_ok=True)
        for path in staging.iterdir():
            shutil.copyfile(path, output / path.name)
    (output / "manifest.json").write_text(
        json.dumps(
            {"fixture_sha256": sha256(fixture_bytes).hexdigest(), "templates": metadata},
            indent=2, sort_keys=True,
        ) + "\n",
        encoding="utf-8",
    )
    print(f"Generated three real-PDF preset samples and first-page thumbnails in {output}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    generate(args.output)


if __name__ == "__main__":
    main()
