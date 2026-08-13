"""Run Tectonic with a fixed command in an ephemeral working directory."""
from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
import os
from pathlib import Path
import subprocess
import tempfile
import time

from pypdf import PdfReader

from app.latex import build_latex
from app.schemas import ResumePresentation, StructuredResume, TemplateVersion


MAX_PDF_BYTES = 5 * 1024 * 1024
MAX_PAGES = 2


class RendererError(RuntimeError):
    def __init__(self, code: str, message: str, status_code: int) -> None:
        super().__init__(message)
        self.code = code
        self.status_code = status_code


@dataclass(frozen=True)
class RenderedPdf:
    content: bytes
    page_count: int
    duration_ms: int

    @property
    def warning(self) -> str | None:
        return "two_pages" if self.page_count == 2 else None


def render_pdf(
    document: StructuredResume,
    template_version: TemplateVersion = "standard-v1",
    presentation: ResumePresentation | None = None,
) -> RenderedPdf:
    started = time.monotonic()
    latex = build_latex(document, template_version, presentation)
    tectonic_binary = os.getenv("TECTONIC_BINARY", "tectonic")
    timeout_seconds = int(os.getenv("RENDER_TIMEOUT_SECONDS", "20"))

    with tempfile.TemporaryDirectory(prefix="resumeiq-render-") as directory:
        workdir = Path(directory)
        source_path = workdir / "resume.tex"
        source_path.write_text(latex, encoding="utf-8")
        command = [
            tectonic_binary,
            "--untrusted",
            "--only-cached",
            "--outdir",
            str(workdir),
            "-Z",
            "deterministic-mode",
            str(source_path),
        ]
        environment = os.environ.copy()
        environment.update(
            {
                "TECTONIC_UNTRUSTED_MODE": "1",
                "SOURCE_DATE_EPOCH": "0",
            }
        )
        try:
            completed = subprocess.run(
                command,
                cwd=workdir,
                env=environment,
                capture_output=True,
                check=False,
                timeout=timeout_seconds,
            )
        except FileNotFoundError as exc:
            raise RendererError("renderer_unavailable", "The PDF renderer is unavailable.", 503) from exc
        except subprocess.TimeoutExpired as exc:
            raise RendererError("render_timeout", "PDF generation took too long.", 504) from exc

        if completed.returncode != 0:
            raise RendererError("compile_failed", "The resume could not be rendered.", 422)

        pdf_path = workdir / "resume.pdf"
        if not pdf_path.is_file():
            raise RendererError("missing_output", "The renderer produced no PDF.", 502)
        content = pdf_path.read_bytes()

    if not content.startswith(b"%PDF"):
        raise RendererError("invalid_output", "The renderer produced an invalid PDF.", 502)
    if len(content) > MAX_PDF_BYTES:
        raise RendererError("output_too_large", "The generated PDF is too large.", 422)

    try:
        page_count = len(PdfReader(BytesIO(content)).pages)
    except Exception as exc:
        raise RendererError("invalid_output", "The renderer produced an invalid PDF.", 502) from exc
    if page_count < 1:
        raise RendererError("invalid_output", "The renderer produced an empty PDF.", 502)
    if page_count > MAX_PAGES:
        raise RendererError(
            "too_many_pages",
            "The resume exceeds two pages. Shorten it before generating the PDF.",
            422,
        )

    return RenderedPdf(
        content=content,
        page_count=page_count,
        duration_ms=round((time.monotonic() - started) * 1000),
    )
