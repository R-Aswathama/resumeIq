"""Observability: request-id + structured request logging, and optional Azure Monitor.

The request middleware is always on (local structured logs + an ``X-Request-ID`` header and
generic 500s that don't leak stack traces). Azure Application Insights is enabled only when
``APPLICATIONINSIGHTS_CONNECTION_STRING`` is set, and imported lazily so it stays optional.
"""
from __future__ import annotations

import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings

logger = logging.getLogger("resumeiq.request")


def _privacy_safe_path(path: str) -> str:
    """Replace bearer tokens and private resource IDs with stable route labels."""
    segments = [segment for segment in path.split("/") if segment]
    resource_index = 1 if segments and segments[0] == "api" else 0
    if len(segments) <= resource_index + 1:
        return path

    resource = segments[resource_index]
    identifier_index = resource_index + 1
    labels = {
        "share": ":token",
        "reports": ":report_id",
        "resumes": ":resume_id",
        "resume": ":resume_id",
        "report": ":report_id",
    }
    if resource in labels:
        segments[identifier_index] = labels[resource]
    if resource == "reports" and len(segments) > identifier_index + 2:
        if segments[identifier_index + 1] == "share-links":
            segments[identifier_index + 2] = ":share_link_id"
    return "/" + "/".join(segments)


class RequestContextMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        request.state.request_id = request_id
        log_path = _privacy_safe_path(request.url.path)
        start = time.perf_counter()

        try:
            response = await call_next(request)
        except Exception as exc:
            duration_ms = (time.perf_counter() - start) * 1000
            logger.error(
                "request_failed id=%s method=%s path=%s duration_ms=%.1f category=%s",
                request_id, request.method, log_path, duration_ms, type(exc).__name__,
            )
            response = JSONResponse(status_code=500, content={"detail": "Internal server error."})
            response.headers["X-Request-ID"] = request_id
            return response

        duration_ms = (time.perf_counter() - start) * 1000
        response.headers["X-Request-ID"] = request_id
        logger.info(
            "request id=%s method=%s path=%s status=%s duration_ms=%.1f",
            request_id, request.method, log_path, response.status_code, duration_ms,
        )
        return response


def configure_monitoring(app: FastAPI) -> None:
    """Attach request logging, and Azure Monitor when a connection string is configured."""
    app.add_middleware(RequestContextMiddleware)

    conn = settings.applicationinsights_connection_string
    if not conn:
        return
    try:
        from azure.monitor.opentelemetry import configure_azure_monitor

        configure_azure_monitor(connection_string=conn)
        logger.info("Azure Application Insights monitoring enabled.")
    except Exception as exc:  # pragma: no cover - optional dependency / config issue
        logger.warning(
            "Application Insights not enabled (%s). Install azure-monitor-opentelemetry.", exc
        )
