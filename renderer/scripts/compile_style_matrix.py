"""Warm font dependencies and prove the complete style matrix compiles offline."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
import os
from pathlib import Path
import subprocess

from pypdf import PdfReader


OUTPUT_ROOT = Path(os.getenv("STYLE_MATRIX_OUTPUT", "/tmp/tectonic-style-matrix"))
REQUIRED_TEXT = (
    "Synthetic Flexible Candidate",
    "Campus Planner",
    "Cloud Developer Certification",
)
EXPECTED_FONT_MARKERS = {
    "lato": "Lato",
    "source-sans": "SourceSansPro",
    "libertinus": "Libertinus",
}
MIN_COMPILE_TIMEOUT_SECONDS = 30
MAX_COMPILE_TIMEOUT_SECONDS = 300
WARM_COMBINATIONS = (
    "lato-balanced-standard-ruled-black-icons",
    "source-sans-balanced-standard-ruled-black-icons",
    "libertinus-balanced-standard-ruled-black-icons",
)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("warm", "smoke", "offline"))
    args = parser.parse_args()
    manifest = _manifest()
    if args.mode == "warm":
        _warm(manifest)
        return
    selected = _smoke_manifest(manifest) if args.mode == "smoke" else manifest
    _compile_offline(selected)
    _validate(selected)


def _manifest() -> list[dict[str, object]]:
    manifest_path = OUTPUT_ROOT / "manifest.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Missing style matrix manifest: {manifest_path}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not isinstance(manifest, list) or len(manifest) != 648:
        raise RuntimeError("Style matrix manifest must contain exactly 648 combinations")
    return manifest


def _warm(manifest: list[dict[str, object]]) -> None:
    import sys

    renderer_root = Path(__file__).resolve().parents[1]
    if str(renderer_root) not in sys.path:
        sys.path.insert(0, str(renderer_root))
    from app.latex import build_latex
    from app.schemas import ResumePresentation, StructuredResume

    by_template_and_combination = {
        (item["template_id"], item["combination_id"]): OUTPUT_ROOT / str(item["source"])
        for item in manifest
    }
    for template_id in ("professional", "compact", "student"):
        for combination in WARM_COMBINATIONS:
            _compile(
                by_template_and_combination[(template_id, combination)],
                only_cached=False,
            )
    # Warm every custom font_size (8.5pt to 13pt in 0.5pt steps, plus presets) against the real
    # flexible-resume fixture so all Computer Modern / fix-cm / FontAwesome5 / math metrics
    # required by validate_style_inheritance.py and runtime rendering are guaranteed cached.
    fixture_doc = StructuredResume.model_validate_json(
        (Path(__file__).resolve().parents[1] / "fixtures" / "flexible-resume.json").read_text(encoding="utf-8")
    )
    all_font_sizes: tuple[str | float, ...] = (
        "small",
        "medium",
        "large",
        8.5,
        9.0,
        9.5,
        10.0,
        10.5,
        11.0,
        11.5,
        12.0,
        12.5,
        13.0,
    )
    for idx, font_size in enumerate(all_font_sizes):
        warm_dir = OUTPUT_ROOT / f"_warm_size_{idx}"
        warm_dir.mkdir(parents=True, exist_ok=True)
        warm_src = warm_dir / "resume.tex"
        presentation = ResumePresentation.model_validate(
            {
                "template_id": "professional",
                "style_options": {"style_revision": "style-v2", "font_size": font_size},
            }
        )
        warm_src.write_text(
            build_latex(fixture_doc, "professional-style-v2", presentation),
            encoding="utf-8",
        )
        _compile(warm_src, only_cached=False)
    _remove_outputs()
    print("Warmed dependencies for every template, font size class, and curated font family")


def _smoke_manifest(manifest: list[dict[str, object]]) -> list[dict[str, object]]:
    selected = [
        item for item in manifest
        if item["combination_id"] in WARM_COMBINATIONS
    ]
    if len(selected) != 9:
        raise RuntimeError(f"Expected 9 style smoke combinations, selected {len(selected)}")
    return selected


def _compile_offline(manifest: list[dict[str, object]]) -> None:
    sources = [OUTPUT_ROOT / str(item["source"]) for item in manifest]
    workers = max(1, min(int(os.getenv("STYLE_MATRIX_WORKERS", "4")), 8))
    with ThreadPoolExecutor(max_workers=workers) as executor:
        list(executor.map(lambda source: _compile(source, only_cached=True), sources))
    print(f"Compiled {len(sources)} style combinations with cached resources only")


def _compile(source: Path, *, only_cached: bool) -> None:
    command = [
        os.getenv("TECTONIC_BINARY", "tectonic"),
        "--untrusted",
    ]
    if only_cached:
        command.append("--only-cached")
    command.extend(("--outdir", str(source.parent), str(source)))
    environment = os.environ.copy()
    environment.update(
        {
            "TECTONIC_UNTRUSTED_MODE": "1",
            "SOURCE_DATE_EPOCH": "0",
        }
    )
    completed = subprocess.run(
        command,
        cwd=source.parent,
        env=environment,
        capture_output=True,
        check=False,
        timeout=_compile_timeout_seconds(),
    )
    if completed.returncode != 0:
        output = (completed.stdout + completed.stderr).decode("utf-8", "replace")[-4000:]
        raise RuntimeError(f"Style compilation failed for {source}:\n{output}")


def _validate(manifest: list[dict[str, object]]) -> None:
    for item in manifest:
        source = OUTPUT_ROOT / str(item["source"])
        pdf_path = source.with_suffix(".pdf")
        if not pdf_path.is_file() or not pdf_path.read_bytes().startswith(b"%PDF"):
            raise RuntimeError(f"Missing or invalid PDF for {source}")
        content = pdf_path.read_bytes()
        reader = PdfReader(BytesIO(content))
        if len(reader.pages) not in (1, 2):
            raise RuntimeError(f"Style fixture must render in one or two pages: {source}")
        expected_font = _expected_font_marker(str(item["combination_id"]))
        embedded_fonts = _embedded_font_names(reader)
        if not any(expected_font in font for font in embedded_fonts):
            raise RuntimeError(
                f"Style fixture did not embed {expected_font}: {source} ({sorted(embedded_fonts)})"
            )
        text = "\n".join(page.extract_text() or "" for page in reader.pages)
        canonical_text = _canonical_text(text)
        missing = [
            value for value in REQUIRED_TEXT
            if _canonical_text(value) not in canonical_text
        ]
        if missing:
            raise RuntimeError(f"Style fixture lost selectable text {missing}: {source}")
    print(f"Validated {len(manifest)} selectable one/two-page style PDFs")


def _canonical_text(value: str) -> str:
    return "".join(character.casefold() for character in value if character.isalnum())


def _compile_timeout_seconds() -> int:
    configured = int(os.getenv("STYLE_MATRIX_TIMEOUT_SECONDS", "120"))
    return max(MIN_COMPILE_TIMEOUT_SECONDS, min(configured, MAX_COMPILE_TIMEOUT_SECONDS))


def _expected_font_marker(combination_id: str) -> str:
    for font_id, marker in EXPECTED_FONT_MARKERS.items():
        if combination_id.startswith(f"{font_id}-"):
            return marker
    raise ValueError(f"Unknown font in style combination: {combination_id}")


def _embedded_font_names(reader: PdfReader) -> set[str]:
    names: set[str] = set()
    for page in reader.pages:
        resources = page.get("/Resources")
        if resources is None:
            continue
        fonts = resources.get("/Font")
        if fonts is None:
            continue
        for reference in fonts.values():
            font = reference.get_object()
            base_font = font.get("/BaseFont")
            if base_font is not None:
                names.add(str(base_font))
    return names


def _remove_outputs() -> None:
    for path in OUTPUT_ROOT.rglob("*"):
        if path.is_file() and path.name not in ("resume.tex", "manifest.json"):
            path.unlink()


if __name__ == "__main__":
    main()
