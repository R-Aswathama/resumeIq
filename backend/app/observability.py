"""Observability: request-id + structured request logging, and optional Azure Monitor.

The request middleware is always on (local structured logs + an ``X-Request-ID`` header and
generic 500s that don't leak stack traces). Azure Application Insights is enabled only when
``APPLICATIONINSIGHTS_CONNECTION_STRING`` is set, and imported lazily so it stays optional.
"""
from __future__ import annotations

import contextvars
import logging
import re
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
        "showcase": ":token",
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


_TRACE_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

_correlation_id_var: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "resumeiq_correlation_id",
    default=None,
)
_request_id_var: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "resumeiq_request_id",
    default=None,
)
_session_id_var: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "resumeiq_session_id",
    default=None,
)


def sanitize_trace_id(value: str | None) -> str | None:
    """Accept only bounded, non-PII alphanumeric trace identifiers."""
    if not value:
        return None
    candidate = value.strip()
    if _TRACE_ID_PATTERN.fullmatch(candidate):
        return candidate
    return None


def get_correlation_id() -> str | None:
    """Return the active correlation ID for the current async task or thread."""
    return _correlation_id_var.get()


def get_request_id() -> str | None:
    """Return the active request ID for the current async task or thread."""
    return _request_id_var.get()


def get_session_id() -> str | None:
    """Return the active anonymous tab session ID for the current async task or thread."""
    return _session_id_var.get()


class TraceContextFilter(logging.Filter):
    """Attach active trace IDs to resumeiq log records for Log Analytics and OTel."""

    def filter(self, record: logging.LogRecord) -> bool:
        corr_id = _correlation_id_var.get()
        req_id = _request_id_var.get()
        sess_id = _session_id_var.get()

        record.correlation_id = corr_id
        record.request_id = req_id
        record.session_id = sess_id

        if getattr(record, "_resumeiq_trace_enriched", False):
            return True

        if not (corr_id or req_id or sess_id):
            return True

        try:
            base_msg = record.getMessage()
        except Exception:
            base_msg = str(record.msg)

        parts: list[str] = []
        if corr_id and "correlation_id=" not in base_msg:
            parts.append(f"correlation_id={corr_id}")
        if req_id and "request_id=" not in base_msg:
            parts.append(f"request_id={req_id}")
        if sess_id and "session_id=" not in base_msg:
            parts.append(f"session_id={sess_id}")

        if parts:
            record.msg = f"{base_msg} {' '.join(parts)}"
            record.args = ()
            record._resumeiq_trace_enriched = True
        return True


_trace_filter = TraceContextFilter()
_log_factory_installed = False


def install_trace_log_filter() -> None:
    """Install TraceContextFilter idempotently on resumeiq loggers, handlers, and record factory."""
    global _log_factory_installed
    app_logger = logging.getLogger("resumeiq")
    if not any(isinstance(existing, TraceContextFilter) for existing in app_logger.filters):
        app_logger.addFilter(_trace_filter)
    for handler in logging.getLogger().handlers:
        if not any(isinstance(existing, TraceContextFilter) for existing in handler.filters):
            handler.addFilter(_trace_filter)

    if not _log_factory_installed:
        prev_factory = logging.getLogRecordFactory()

        def _trace_record_factory(*args, **kwargs):
            record = prev_factory(*args, **kwargs)
            if (
                record.name == "resumeiq"
                or record.name.startswith("resumeiq.")
                or record.name == "uvicorn.error"
            ):
                _trace_filter.filter(record)
            return record

        logging.setLogRecordFactory(_trace_record_factory)
        _log_factory_installed = True


install_trace_log_filter()


class RequestContextMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = sanitize_trace_id(request.headers.get("x-request-id")) or uuid.uuid4().hex[:12]
        correlation_id = sanitize_trace_id(request.headers.get("x-correlation-id")) or request_id
        session_id = sanitize_trace_id(request.headers.get("x-session-id"))

        request.state.request_id = request_id
        request.state.correlation_id = correlation_id
        request.state.session_id = session_id

        req_token = _request_id_var.set(request_id)
        corr_token = _correlation_id_var.set(correlation_id)
        sess_token = _session_id_var.set(session_id)

        log_path = _privacy_safe_path(request.url.path)
        start = time.perf_counter()

        try:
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
                response.headers["X-Correlation-ID"] = correlation_id
                return response

            duration_ms = (time.perf_counter() - start) * 1000
            response.headers["X-Request-ID"] = request_id
            response.headers["X-Correlation-ID"] = correlation_id
            logger.info(
                "request id=%s method=%s path=%s status=%s duration_ms=%.1f",
                request_id, request.method, log_path, response.status_code, duration_ms,
            )
            return response
        finally:
            _session_id_var.reset(sess_token)
            _correlation_id_var.reset(corr_token)
            _request_id_var.reset(req_token)


def configure_monitoring(app: FastAPI) -> None:
    """Attach request logging, and Azure Monitor when a connection string is configured."""
    install_trace_log_filter()
    app.add_middleware(RequestContextMiddleware)

    conn = settings.applicationinsights_connection_string
    if not conn:
        return
    try:
        from azure.monitor.opentelemetry import configure_azure_monitor

        configure_azure_monitor(connection_string=conn)
        install_trace_log_filter()
        logger.info("Azure Application Insights monitoring enabled.")
    except Exception as exc:  # pragma: no cover - optional dependency / config issue
        logger.warning(
            "Application Insights not enabled (%s). Install azure-monitor-opentelemetry.", exc
        )
