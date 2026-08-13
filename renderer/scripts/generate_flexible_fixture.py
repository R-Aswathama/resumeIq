"""Generate the flexible resume TeX fixture used by the renderer image build."""
from pathlib import Path
import sys


RENDERER_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RENDERER_ROOT))

from app.latex import build_latex  # noqa: E402
from app.schemas import StructuredResume  # noqa: E402


FIXTURE_PATH = Path("fixtures/flexible-resume.json")
OUTPUT_PATH = Path("/tmp/tectonic-flexible/resume.tex")


def main() -> None:
    if not FIXTURE_PATH.is_file():
        raise FileNotFoundError(f"Missing renderer fixture: {FIXTURE_PATH}")
    document = StructuredResume.model_validate_json(
        FIXTURE_PATH.read_text(encoding="utf-8")
    )
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        build_latex(document, "standard-v2"),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()