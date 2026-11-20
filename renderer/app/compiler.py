"""Run Tectonic with a fixed command in an ephemeral working directory."""
from __future__ import annotations

import asyncio
from collections import OrderedDict
from dataclasses import dataclass
import hashlib
from io import BytesIO
import logging
import os
from pathlib import Path
import subprocess
import tempfile
import threading
import time

from pypdf import PdfReader

from app.latex import build_latex
from app.schemas import ResumePresentation, StructuredResume, TemplateVersion


from .tracing import get_correlation_id, get_request_id, install_renderer_trace_filter

logger = logging.getLogger("resumeiq.renderer.compiler")
install_renderer_trace_filter()
MAX_PDF_BYTES = 5 * 1024 * 1024
MAX_PAGES = 2
DEFAULT_TIMEOUT_SECONDS = 35

_CACHE_LOCK = threading.Lock()
# key -> (timestamp, RenderedPdf)
_PDF_CACHE: OrderedDict[str, tuple[float, RenderedPdf]] = OrderedDict()
_CACHE_MAX_SIZE = 128
_CACHE_TTL_SECONDS = 1800  # 30 minutes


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


def get_cached_pdf(latex: str) -> RenderedPdf | None:
    cache_key = hashlib.sha256(latex.encode("utf-8")).hexdigest()
    now = time.monotonic()
    with _CACHE_LOCK:
        if cache_key in _PDF_CACHE:
            ts, hit = _PDF_CACHE[cache_key]
            if now - ts <= _CACHE_TTL_SECONDS:
                _PDF_CACHE.move_to_end(cache_key)
                return RenderedPdf(content=hit.content, page_count=hit.page_count, duration_ms=0)
            del _PDF_CACHE[cache_key]
    return None


def store_cached_pdf(latex: str, rendered: RenderedPdf) -> None:
    cache_key = hashlib.sha256(latex.encode("utf-8")).hexdigest()
    now = time.monotonic()
    with _CACHE_LOCK:
        _PDF_CACHE[cache_key] = (now, rendered)
        _PDF_CACHE.move_to_end(cache_key)
        while len(_PDF_CACHE) > _CACHE_MAX_SIZE:
            _PDF_CACHE.popitem(last=False)


def clear_pdf_cache() -> None:
    with _CACHE_LOCK:
        _PDF_CACHE.clear()


def _validate_and_build_pdf(content: bytes, started: float, latex: str) -> RenderedPdf:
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

    rendered = RenderedPdf(
        content=content,
        page_count=page_count,
        duration_ms=round((time.monotonic() - started) * 1000),
    )
    store_cached_pdf(latex, rendered)
    return rendered


def render_pdf(
    document: StructuredResume,
    template_version: TemplateVersion = "standard-v1",
    presentation: ResumePresentation | None = None,
) -> RenderedPdf:
    started = time.monotonic()
    latex = build_latex(document, template_version, presentation)
    cached = get_cached_pdf(latex)
    if cached is not None:
        return cached

    tectonic_binary = os.getenv("TECTONIC_BINARY", "tectonic")
    timeout_seconds = int(os.getenv("RENDER_TIMEOUT_SECONDS", str(DEFAULT_TIMEOUT_SECONDS)))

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
            err = completed.stderr.decode("utf-8", errors="replace") if completed.stderr else ""
            out = completed.stdout.decode("utf-8", errors="replace") if completed.stdout else ""
            logger.error(
                "Tectonic compilation failed returncode=%s correlation_id=%s request_id=%s stderr=%s stdout=%s",
                completed.returncode,
                get_correlation_id() or "-",
                get_request_id() or "-",
                err[:500],
                out[:500],
            )
            raise RendererError("compile_failed", "The resume could not be rendered.", 422)

        pdf_path = workdir / "resume.pdf"
        if not pdf_path.is_file():
            raise RendererError("missing_output", "The renderer produced no PDF.", 502)
        content = pdf_path.read_bytes()

    return _validate_and_build_pdf(content, started, latex)


async def render_pdf_async(
    document: StructuredResume,
    template_version: TemplateVersion = "standard-v1",
    presentation: ResumePresentation | None = None,
) -> RenderedPdf:
    started = time.monotonic()
    latex = build_latex(document, template_version, presentation)
    cached = get_cached_pdf(latex)
    if cached is not None:
        return cached

    tectonic_binary = os.getenv("TECTONIC_BINARY", "tectonic")
    timeout_seconds = int(os.getenv("RENDER_TIMEOUT_SECONDS", str(DEFAULT_TIMEOUT_SECONDS)))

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
            proc = await asyncio.create_subprocess_exec(
                *command,
                cwd=workdir,
                env=environment,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
        except FileNotFoundError as exc:
            raise RendererError("renderer_unavailable", "The PDF renderer is unavailable.", 503) from exc

        try:
            stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=timeout_seconds)
        except asyncio.CancelledError:
            try:
                proc.kill()
                await proc.wait()
            except ProcessLookupError:
                pass
            raise
        except asyncio.TimeoutError as exc:
            try:
                proc.kill()
                await proc.wait()
            except ProcessLookupError:
                pass
            raise RendererError("render_timeout", "PDF generation took too long.", 504) from exc

        if proc.returncode != 0:
            err = stderr.decode("utf-8", errors="replace") if stderr else ""
            out = stdout.decode("utf-8", errors="replace") if stdout else ""
            logger.error(
                "Tectonic async compilation failed returncode=%s correlation_id=%s request_id=%s stderr=%s stdout=%s",
                proc.returncode,
                get_correlation_id() or "-",
                get_request_id() or "-",
                err[:500],
                out[:500],
            )
            raise RendererError("compile_failed", "The resume could not be rendered.", 422)

        pdf_path = workdir / "resume.pdf"
        if not pdf_path.is_file():
            raise RendererError("missing_output", "The renderer produced no PDF.", 502)
        content = pdf_path.read_bytes()

    return _validate_and_build_pdf(content, started, latex)
