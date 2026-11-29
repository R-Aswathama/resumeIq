"""Internal-only HTTP boundary for exact fixed-template resume rendering."""
from __future__ import annotations

import asyncio
import hashlib
import logging
from time import perf_counter
import uuid

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response

from app.compiler import (
    RenderedPdf,
    RendererError,
    clear_pdf_cache,
    get_cached_pdf,
    render_pdf_async,
    store_cached_pdf,
)
from app.latex import build_latex
from app.schemas import RenderRequest


from starlette.middleware.base import BaseHTTPMiddleware

from .tracing import (
    get_correlation_id,
    install_renderer_trace_filter,
    reset_trace_context,
    sanitize_trace_id,
    set_trace_context,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("resumeiq.renderer")
install_renderer_trace_filter()
app = FastAPI(title="ResumeIQ Renderer", docs_url=None, redoc_url=None, openapi_url=None)
_compile_slot = asyncio.Semaphore(1)
_max_request_bytes = 512 * 1024

# Default rendering engine (can be monkeypatched by tests as sync or async)
render_pdf = render_pdf_async


@app.middleware("http")
async def limit_request_size(request: Request, call_next):
    content_length = request.headers.get("content-length")
    if content_length and content_length.isdigit() and int(content_length) > _max_request_bytes:
        return JSONResponse(
            status_code=413,
            content={"detail": {"code": "request_too_large", "message": "The render request is too large."}},
        )
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_request: Request, exc: RequestValidationError):
    errors = [
        {"location": [str(item) for item in error["loc"]], "type": error["type"]}
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"detail": {"code": "invalid_request", "message": "The render request is invalid.", "errors": errors}},
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "resumeiq-renderer", "template": "standard-v2"}


def _build_render_response(
    rendered: RenderedPdf,
    payload: RenderRequest,
    request_id: str,
    correlation_id: str | None = None,
) -> Response:
    etag = hashlib.sha256(rendered.content).hexdigest()
    headers = {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Resume-Page-Count": str(rendered.page_count),
        "X-Resume-Template-Version": payload.template_version,
        "X-Request-ID": request_id,
        "X-Correlation-ID": correlation_id or request_id,
        "ETag": f'W/"{etag}"',
    }
    if payload.presentation is not None:
        headers["X-Resume-Template-ID"] = payload.presentation.template_id
    if rendered.warning:
        headers["X-Resume-Warning"] = rendered.warning
    return Response(content=rendered.content, media_type="application/pdf", headers=headers)


def _cached_response(cached: RenderedPdf, payload: RenderRequest, request_id: str, client_etag: str | None) -> Response:
    etag = hashlib.sha256(cached.content).hexdigest()
    if client_etag and client_etag.strip() in {f'W/"{etag}"', f'"{etag}"', etag}:
        headers = {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
            "X-Resume-Page-Count": str(cached.page_count),
            "X-Resume-Template-Version": payload.template_version,
            "X-Request-ID": request_id,
            "ETag": f'W/"{etag}"',
        }
        if payload.presentation is not None:
            headers["X-Resume-Template-ID"] = payload.presentation.template_id
        if cached.warning:
            headers["X-Resume-Warning"] = cached.warning
        return Response(status_code=304, headers=headers)
    return _build_render_response(cached, payload, request_id)


@app.post("/render")
async def render(payload: RenderRequest, request: Request) -> Response:
    request_id = getattr(request.state, "request_id", None) or _safe_request_id(request.headers.get("x-request-id"))
    correlation_id = getattr(request.state, "correlation_id", None) or get_correlation_id() or request_id

    latex = None
    # Fast path: check in-memory cache before taking the compile lock
    try:
        latex = build_latex(payload.document, payload.template_version, payload.presentation)
        cached = get_cached_pdf(latex)
        if cached is not None:
            request.state.pdf_cache = "hit"
            return _cached_response(cached, payload, request_id, request.headers.get("if-none-match"))
    except Exception:
        latex = None

    if await request.is_disconnected():
        logger.info("Client disconnected before render request_id=%s", request_id)
        return Response(status_code=499)

    request.state.pdf_cache = "miss"
    queued = perf_counter()
    try:
        async with _compile_slot:
            request.state.queue_ms = (perf_counter() - queued) * 1000
            if await request.is_disconnected():
                logger.info("Client disconnected while waiting for compile slot request_id=%s", request_id)
                return Response(status_code=499)

            # Another request may have compiled this document while we waited.
            cached = get_cached_pdf(latex) if latex is not None else None
            if cached is not None:
                request.state.pdf_cache = "hit_after_wait"
                return _cached_response(cached, payload, request_id, request.headers.get("if-none-match"))

            if asyncio.iscoroutinefunction(render_pdf):
                rendered = await render_pdf(
                    payload.document,
                    payload.template_version,
                    payload.presentation,
                )
            else:
                rendered = await asyncio.to_thread(
                    render_pdf,
                    payload.document,
                    payload.template_version,
                    payload.presentation,
                )
            if latex is not None:
                try:
                    store_cached_pdf(latex, rendered)
                except Exception:
                    pass
    except RendererError as exc:
        request.state.failure_code = exc.code
        logger.warning("Resume render failed request_id=%s code=%s", request_id, exc.code)
        raise HTTPException(
            status_code=exc.status_code,
            detail={"code": exc.code, "message": str(exc)},
        ) from exc

    logger.info(
        "Resume render completed request_id=%s pages=%s bytes=%s duration_ms=%s",
        request_id,
        rendered.page_count,
        len(rendered.content),
        rendered.duration_ms,
    )
    return _build_render_response(rendered, payload, request_id, correlation_id)


class RendererTraceMiddleware(BaseHTTPMiddleware):
    """Extract, bind, log, and echo X-Correlation-ID and X-Request-ID for all renderer calls."""

    async def dispatch(self, request: Request, call_next):
        request_id = _safe_request_id(request.headers.get("x-request-id"))
        correlation_id = sanitize_trace_id(request.headers.get("x-correlation-id")) or request_id
        request.state.request_id = request_id
        request.state.correlation_id = correlation_id
        tokens = set_trace_context(correlation_id, request_id)
        status = 500
        try:
            response = await call_next(request)
            status = response.status_code
            response.headers["X-Request-ID"] = request_id
            response.headers["X-Correlation-ID"] = correlation_id
            return response
        except asyncio.CancelledError:
            status = 499
            raise
        finally:
            if request.method == "POST" and request.url.path == "/render":
                fallback_code = {413: "request_too_large", 422: "invalid_request", 499: "client_closed"}.get(status)
                if status >= 500:
                    fallback_code = "internal_error"
                logger.info(
                    "pdf_render cache=%s status=%s queue_ms=%s failure=%s",
                    getattr(request.state, "pdf_cache", "unchecked"), status,
                    round(request.state.queue_ms, 3) if hasattr(request.state, "queue_ms") else "none",
                    getattr(request.state, "failure_code", fallback_code or "none"),
                )
            reset_trace_context(tokens)


app.add_middleware(RendererTraceMiddleware)


def _safe_request_id(value: str | None) -> str:
    return sanitize_trace_id(value) or uuid.uuid4().hex
