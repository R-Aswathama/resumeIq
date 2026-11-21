"""Compile independent overrides and compare accent-only PDF layout to the defaults."""
from __future__ import annotations

from io import BytesIO
from pathlib import Path
import sys

from pypdf import PdfReader


RENDERER_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RENDERER_ROOT))

from app.compiler import RendererError, render_pdf  # noqa: E402
from app.schemas import ResumePresentation, StructuredResume  # noqa: E402
from scripts.compile_style_matrix import (  # noqa: E402
    EXPECTED_FONT_MARKERS,
    REQUIRED_TEXT,
    _canonical_text,
    _embedded_font_names,
)


LAYOUT_VERSIONS = {
    "professional": "standard-v2",
    "compact": "compact-v1",
    "student": "student-v1",
}
OVERRIDE_OPTIONS = {
    "font_family": ("lato", "source-sans", "libertinus"),
    "density": ("compact", "balanced", "spacious"),
    "margin": ("narrow", "standard", 0.4, 0.55, 0.8),
    "heading_style": ("ruled", "clean"),
    "accent_color": ("black", "navy", "teal", "slate", "forest"),
    "contact_icons": (True, False),
    "header_alignment": ("center", "left"),
    "font_size": ("small", "medium", "large", 8.5, 9.5, 10.5, 12.5, 13),
}


def text_layout(reader: PdfReader) -> list[tuple]:
    """Compare page geometry, fonts, and positioned text, not PDF metadata."""
    layout = []
    for page_index, page in enumerate(reader.pages):
        layout.append((page_index, "page", tuple(float(value) for value in page.mediabox)))

        def visit(text, current_matrix, text_matrix, font, size):
            if not text.strip():
                return
            layout.append((
                page_index,
                text,
                tuple(round(float(value), 5) for value in current_matrix),
                tuple(round(float(value), 5) for value in text_matrix),
                str(font.get("/BaseFont")) if font else None,
                round(float(size), 5),
            ))

        page.extract_text(visitor_text=visit)
    return layout


def validate_content(reader: PdfReader) -> None:
    text = _canonical_text("\n".join(page.extract_text() or "" for page in reader.pages))
    for required in REQUIRED_TEXT:
        if _canonical_text(required) not in text:
            raise RuntimeError(f"Style override lost selectable text: {required}")


def main() -> None:
    document = StructuredResume.model_validate_json(
        (RENDERER_ROOT / "fixtures" / "flexible-resume.json").read_text(encoding="utf-8")
    )
    compiled = 0
    for template_id, baseline_version in LAYOUT_VERSIONS.items():
        baseline = render_pdf(document, baseline_version, ResumePresentation(template_id=template_id))
        baseline_reader = PdfReader(BytesIO(baseline.content))
        expected_layout = text_layout(baseline_reader)
        compiled += 1
        cases = [{}]
        cases.extend({field: value} for field, values in OVERRIDE_OPTIONS.items() for value in values)
        cases.append({"font_family": "source-sans", "margin": "narrow", "heading_style": "clean", "accent_color": "navy", "contact_icons": False})
        for overrides in cases:
            presentation = ResumePresentation.model_validate({
                "template_id": template_id,
                "style_options": {"style_revision": "style-v2", **overrides},
            })
            try:
                result = render_pdf(document, f"{template_id}-style-v2", presentation)
            except RendererError as exc:
                raise RuntimeError(
                    f"Failed rendering {template_id}-style-v2 with overrides={overrides}: {exc.code} ({exc})"
                ) from exc
            reader = PdfReader(BytesIO(result.content))
            validate_content(reader)
            if not overrides or set(overrides) == {"accent_color"}:
                if text_layout(reader) != expected_layout:
                    raise RuntimeError(f"An accent-only change moved or restyled text: {template_id} {overrides}")
            if "font_family" in overrides:
                expected_font = EXPECTED_FONT_MARKERS[overrides["font_family"]]
                if not any(expected_font in font for font in _embedded_font_names(reader)):
                    raise RuntimeError(f"Style override did not embed {expected_font}: {template_id}")
            compiled += 1
        print(f"Verified independent style overrides for {template_id}", flush=True)
    print(f"Validated {compiled} PDFs; inherited/accent-only text layout and fonts match each original template.")


if __name__ == "__main__":
    main()
