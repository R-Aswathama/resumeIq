"""PII-safe HTTP client for the internal fixed-template renderer."""
from __future__ import annotations

from dataclasses import dataclass
import re

import httpx

from app.config import settings
from app.schemas.resume import ResumePresentation, ResumeTemplateVersion, StructuredResume


_request_id_pattern = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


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


async def render_resume_pdf(
    document: StructuredResume,
    request_id: str | None,
    *,
    template_version: ResumeTemplateVersion,
    presentation: ResumePresentation | None = None,
    transport: httpx.AsyncBaseTransport | None = None,
) -> RenderedResumePdf:
    if not settings.resume_renderer_url:
        raise RendererClientError(
            "renderer_unavailable",
            "PDF generation is not available yet.",
            503,
        )

    headers = {"X-Request-ID": _safe_request_id(request_id)}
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
    return RenderedResumePdf(
        content=response.content,
        page_count=page_count,
        template_version=template_version,
        presentation=presentation,
        warning=warning if warning == "two_pages" else None,
    )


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
