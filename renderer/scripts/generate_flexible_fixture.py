"""Generate the flexible resume TeX fixture used by the renderer image build."""
from pathlib import Path
import sys


RENDERER_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RENDERER_ROOT))

from app.latex import build_latex  # noqa: E402
from app.schemas import ResumePresentation, StructuredResume  # noqa: E402


FIXTURE_PATH = Path("fixtures/flexible-resume.json")
OUTPUT_ROOT = Path("/tmp/tectonic-flexible")


def main() -> None:
    if not FIXTURE_PATH.is_file():
        raise FileNotFoundError(f"Missing renderer fixture: {FIXTURE_PATH}")
    document = StructuredResume.model_validate_json(
        FIXTURE_PATH.read_text(encoding="utf-8")
    )
    template_versions = {
        "professional": "standard-v2",
        "compact": "compact-v1",
        "student": "student-v1",
        "modern": "modern-v1",
        "minimal": "minimal-v1",
        "executive": "executive-v1",
    }
    for template_id, template_version in template_versions.items():
        output_path = OUTPUT_ROOT / template_id / "resume.tex"
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(
            build_latex(
                document,
                template_version,
                ResumePresentation(template_id=template_id),
            ),
            encoding="utf-8",
        )


if __name__ == "__main__":
    main()