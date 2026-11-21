"""Generate every application-owned template/style combination for offline validation."""
from __future__ import annotations

from itertools import product
import json
import os
from pathlib import Path
import sys


RENDERER_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RENDERER_ROOT))

from app.latex import build_latex  # noqa: E402
from app.schemas import RenderRequest, ResumePresentation, StructuredResume  # noqa: E402


FIXTURE_PATH = RENDERER_ROOT / "fixtures" / "flexible-resume.json"
OUTPUT_ROOT = Path(os.getenv("STYLE_MATRIX_OUTPUT", "/tmp/tectonic-style-matrix"))
TEMPLATE_VERSIONS = {
    "professional": "professional-style-v2",
    "compact": "compact-style-v2",
    "student": "student-style-v2",
}
FONT_FAMILIES = ("lato", "source-sans", "libertinus")
DENSITIES = ("compact", "balanced", "spacious")
MARGINS = ("narrow", "standard")
HEADING_STYLES = ("ruled", "clean")
ACCENT_COLORS = ("black", "navy", "teal")
CONTACT_ICON_OPTIONS = (True, False)


def main() -> None:
    if not FIXTURE_PATH.is_file():
        raise FileNotFoundError(f"Missing renderer fixture: {FIXTURE_PATH}")
    document = StructuredResume.model_validate_json(
        FIXTURE_PATH.read_text(encoding="utf-8")
    )
    manifest: list[dict[str, object]] = []
    for template_id, template_version in TEMPLATE_VERSIONS.items():
        combinations = product(
            FONT_FAMILIES,
            DENSITIES,
            MARGINS,
            HEADING_STYLES,
            ACCENT_COLORS,
            CONTACT_ICON_OPTIONS,
        )
        for font_family, density, margin, heading_style, accent_color, contact_icons in combinations:
            presentation = ResumePresentation.model_validate(
                {
                    "template_id": template_id,
                    "style_options": {
                        "style_revision": "style-v2",
                        "font_family": font_family,
                        "density": density,
                        "margin": margin,
                        "heading_style": heading_style,
                        "accent_color": accent_color,
                        "contact_icons": contact_icons,
                    },
                }
            )
            request = RenderRequest(
                template_version=template_version,
                presentation=presentation,
                document=document,
            )
            combination_id = "-".join(
                (
                    font_family,
                    density,
                    margin,
                    heading_style,
                    accent_color,
                    "icons" if contact_icons else "plain-contact",
                )
            )
            output_dir = OUTPUT_ROOT / template_id / combination_id
            output_dir.mkdir(parents=True, exist_ok=True)
            source_path = output_dir / "resume.tex"
            source_path.write_text(
                build_latex(request.document, request.template_version, request.presentation),
                encoding="utf-8",
            )
            manifest.append(
                {
                    "template_id": template_id,
                    "template_version": template_version,
                    "combination_id": combination_id,
                    "source": str(source_path.relative_to(OUTPUT_ROOT)),
                }
            )

    expected = len(TEMPLATE_VERSIONS) * len(FONT_FAMILIES) * len(DENSITIES) * len(MARGINS) * len(HEADING_STYLES) * len(ACCENT_COLORS) * len(CONTACT_ICON_OPTIONS)
    if len(manifest) != expected:
        raise RuntimeError(f"Expected {expected} style combinations, generated {len(manifest)}")
    (OUTPUT_ROOT / "manifest.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True),
        encoding="utf-8",
    )
    print(f"Generated {len(manifest)} style combinations in {OUTPUT_ROOT}")


if __name__ == "__main__":
    main()
