"""Internal-only HTTP boundary for exact fixed-template resume rendering."""
from __future__ import annotations

import asyncio
import logging
import re
import uuid

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response

from app.compiler import RendererError, render_pdf
from app.schemas import RenderRequest


logger = logging.getLogger("resumeiq.renderer")
app = FastAPI(title="ResumeIQ Renderer", docs_url=None, redoc_url=None, openapi_url=None)
_compile_slot = asyncio.Semaphore(1)
_request_id_pattern = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
_max_request_bytes = 512 * 1024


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
    return {"status": "ok", "service": "resumeiq-renderer", "template": "standard-v1"}


@app.post("/render")
async def render(payload: RenderRequest, request: Request) -> Response:
    request_id = _safe_request_id(request.headers.get("x-request-id"))
    try:
        async with _compile_slot:
            rendered = await asyncio.to_thread(
                render_pdf,
                payload.document,
                payload.template_version,
                payload.presentation,
            )
    except RendererError as exc:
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
    headers = {
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Resume-Page-Count": str(rendered.page_count),
        "X-Resume-Template-Version": payload.template_version,
        "X-Request-ID": request_id,
    }
    if payload.presentation is not None:
        headers["X-Resume-Template-ID"] = payload.presentation.template_id
    if rendered.warning:
        headers["X-Resume-Warning"] = rendered.warning
    return Response(content=rendered.content, media_type="application/pdf", headers=headers)


def _safe_request_id(value: str | None) -> str:
    if value and _request_id_pattern.fullmatch(value):
        return value
    return uuid.uuid4().hex
