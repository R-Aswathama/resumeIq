"""PII-safe HTTP client for the internal fixed-template renderer."""
from __future__ import annotations

from collections import OrderedDict
from dataclasses import dataclass
import hashlib
import json
import logging
import re
import threading
import time

import httpx

from app.config import settings
from app.schemas.resume import ResumePresentation, ResumeTemplateVersion, StructuredResume


from ..observability import get_correlation_id, sanitize_trace_id

logger = logging.getLogger("resumeiq.renderer_client")
_request_id_pattern = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

_CLIENT_CACHE_LOCK = threading.Lock()
# key -> (timestamp, RenderedResumePdf)
_CLIENT_PDF_CACHE: OrderedDict[str, tuple[float, RenderedResumePdf]] = OrderedDict()
_CLIENT_CACHE_MAX_SIZE = 128
_CLIENT_CACHE_TTL_SECONDS = 1800  # 30 minutes


class RendererClientError(RuntimeError):
    def __init__(self, code: str, message: str, status_code: int) -> None:
        super().__init__(message)
        self.code = code
        self.status_code = status_code


@dataclass(frozen=True)
class RenderedResumePdf:
    content: bytes
    page_count: int
    template_version: ResumeTemplateVersion
    presentation: ResumePresentation | None = None
    warning: str | None = None
    etag: str | None = None
    cached_at: float = 0.0


def compute_cache_key(
    document: StructuredResume,
    template_version: ResumeTemplateVersion,
    presentation: ResumePresentation | None,
) -> str:
    raw = {
        "template_version": template_version,
        "presentation": presentation.model_dump(mode="json") if presentation else None,
        "document": document.model_dump(mode="json"),
    }
    dumped = json.dumps(raw, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(dumped.encode("utf-8")).hexdigest()


_cache_key = compute_cache_key


def get_cached_rendered_pdf(
    document: StructuredResume,
    template_version: ResumeTemplateVersion,
    presentation: ResumePresentation | None,
) -> RenderedResumePdf | None:
    key = _cache_key(document, template_version, presentation)
    now = time.monotonic()
    with _CLIENT_CACHE_LOCK:
        if key in _CLIENT_PDF_CACHE:
            cached_time, item = _CLIENT_PDF_CACHE[key]
            if now - cached_time <= _CLIENT_CACHE_TTL_SECONDS:
                _CLIENT_PDF_CACHE.move_to_end(key)
                return item
            del _CLIENT_PDF_CACHE[key]
    return None


def store_cached_rendered_pdf(
    document: StructuredResume,
    template_version: ResumeTemplateVersion,
    presentation: ResumePresentation | None,
    rendered: RenderedResumePdf,
) -> None:
    key = _cache_key(document, template_version, presentation)
    now = time.monotonic()
    with _CLIENT_CACHE_LOCK:
        _CLIENT_PDF_CACHE[key] = (now, rendered)
        _CLIENT_PDF_CACHE.move_to_end(key)
        while len(_CLIENT_PDF_CACHE) > _CLIENT_CACHE_MAX_SIZE:
            _CLIENT_PDF_CACHE.popitem(last=False)


def clear_client_pdf_cache() -> None:
    with _CLIENT_CACHE_LOCK:
        _CLIENT_PDF_CACHE.clear()


async def render_resume_pdf(
    document: StructuredResume,
    request_id: str | None,
    *,
    template_version: ResumeTemplateVersion,
    presentation: ResumePresentation | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
    correlation_id: str | None = None,
) -> RenderedResumePdf:
    # Fast path: in-memory cache check before network call (only when using default transport)
    if transport is None:
        cached = get_cached_rendered_pdf(document, template_version, presentation)
        logger.info("pdf_client_cache result=%s", "hit" if cached is not None else "miss")
        if cached is not None:
            return cached

    if not settings.resume_renderer_url:
        raise RendererClientError(
            "renderer_unavailable",
            "PDF generation is not available yet.",
            503,
        )

    effective_request_id = _safe_request_id(request_id)
    effective_correlation_id = (
        sanitize_trace_id(correlation_id)
        or sanitize_trace_id(get_correlation_id())
        or sanitize_trace_id(request_id)
        or effective_request_id
    )
    headers = {
        "X-Request-ID": effective_request_id,
        "X-Correlation-ID": effective_correlation_id,
    }
    timeout = httpx.Timeout(settings.resume_renderer_timeout_seconds)
    try:
        async with httpx.AsyncClient(
            timeout=timeout,
            follow_redirects=False,
            transport=transport,
            trust_env=False,
        ) as client:
            payload = {
                "template_version": template_version,
                "document": document.model_dump(mode="json"),
            }
            if presentation is not None:
                payload["presentation"] = presentation.model_dump(mode="json")
            response = await client.post(
                settings.resume_renderer_url.rstrip("/") + "/render",
                json=payload,
                headers=headers,
            )
    except httpx.TimeoutException as exc:
        raise RendererClientError(
            "render_timeout",
            "PDF generation took too long. Please try again.",
            504,
        ) from exc
    except httpx.RequestError as exc:
        raise RendererClientError(
            "renderer_unavailable",
            "PDF generation is temporarily unavailable.",
            503,
        ) from exc

    if response.status_code != 200:
        logger.warning(
            "Resume renderer returned error status=%s correlation_id=%s request_id=%s",
            response.status_code,
            headers.get("X-Correlation-ID"),
            headers.get("X-Request-ID"),
        )
        code, message = _safe_renderer_error(response)
        status_code = response.status_code if response.status_code in {413, 422, 504} else 503
        raise RendererClientError(code, message, status_code)
    if response.headers.get("content-type", "").split(";", 1)[0] != "application/pdf":
        raise RendererClientError("invalid_renderer_response", "PDF generation failed.", 502)
    if not response.content.startswith(b"%PDF"):
        raise RendererClientError("invalid_renderer_response", "PDF generation failed.", 502)

    try:
        page_count = int(response.headers["x-resume-page-count"])
    except (KeyError, TypeError, ValueError) as exc:
        raise RendererClientError("invalid_renderer_response", "PDF generation failed.", 502) from exc
    if page_count not in {1, 2}:
        raise RendererClientError("invalid_renderer_response", "PDF generation failed.", 502)
    rendered_template_version = response.headers.get("x-resume-template-version")
    if rendered_template_version != template_version:
        raise RendererClientError("invalid_renderer_response", "PDF generation failed.", 502)
    if presentation is not None:
        rendered_template_id = response.headers.get("x-resume-template-id")
        if rendered_template_id != presentation.template_id:
            raise RendererClientError("invalid_renderer_response", "PDF generation failed.", 502)

    warning = response.headers.get("x-resume-warning")
    key = compute_cache_key(document, template_version, presentation)
    result = RenderedResumePdf(
        content=response.content,
        page_count=page_count,
        template_version=template_version,
        presentation=presentation,
        warning=warning if warning == "two_pages" else None,
        etag=key,
        cached_at=time.monotonic(),
    )
    if transport is None:
        store_cached_rendered_pdf(document, template_version, presentation, result)
    return result


def _safe_request_id(value: str | None) -> str:
    return value if value and _request_id_pattern.fullmatch(value) else "resume-render"


def _safe_renderer_error(response: httpx.Response) -> tuple[str, str]:
    try:
        detail = response.json().get("detail", {})
    except (TypeError, ValueError):
        detail = {}
    code = detail.get("code") if isinstance(detail, dict) else None
    allowed = {
        "compile_failed": "The resume could not be rendered.",
        "invalid_request": "The resume contains invalid content.",
        "output_too_large": "The generated PDF is too large.",
        "render_timeout": "PDF generation took too long. Please try again.",
        "request_too_large": "The resume is too large to render.",
        "too_many_pages": "The resume exceeds two pages. Shorten it before generating the PDF.",
    }
    if code in allowed:
        return code, allowed[code]
    return "renderer_unavailable", "PDF generation is temporarily unavailable."
