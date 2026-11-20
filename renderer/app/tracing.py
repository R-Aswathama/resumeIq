"""Request and correlation trace context helpers for the LaTeX renderer service."""
from __future__ import annotations

import contextvars
import logging
import re

_TRACE_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]{1,64}$")

_correlation_id_var: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "renderer_correlation_id",
    default=None,
)
_request_id_var: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "renderer_request_id",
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
    """Return the active correlation ID for the current render request."""
    return _correlation_id_var.get()


def get_request_id() -> str | None:
    """Return the active request ID for the current render request."""
    return _request_id_var.get()


def set_trace_context(
    correlation_id: str | None,
    request_id: str | None,
) -> tuple[contextvars.Token[str | None], contextvars.Token[str | None]]:
    """Bind correlation and request IDs into contextvars and return reset tokens."""
    return _correlation_id_var.set(correlation_id), _request_id_var.set(request_id)


def reset_trace_context(
    tokens: tuple[contextvars.Token[str | None], contextvars.Token[str | None]],
) -> None:
    """Restore previous correlation and request ID contextvars."""
    corr_token, req_token = tokens
    _request_id_var.reset(req_token)
    _correlation_id_var.reset(corr_token)


class RendererTraceFilter(logging.Filter):
    """Attach active correlation and request IDs to renderer log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        corr_id = _correlation_id_var.get()
        req_id = _request_id_var.get()

        record.correlation_id = corr_id
        record.request_id = req_id

        if getattr(record, "_resumeiq_trace_enriched", False):
            return True

        if not (corr_id or req_id):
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

        if parts:
            record.msg = f"{base_msg} {' '.join(parts)}"
            record.args = ()
            record._resumeiq_trace_enriched = True
        return True


_trace_filter = RendererTraceFilter()
_log_factory_installed = False


def install_renderer_trace_filter() -> None:
    """Install RendererTraceFilter idempotently on renderer loggers and record factory."""
    global _log_factory_installed
    renderer_logger = logging.getLogger("resumeiq.renderer")
    if not any(isinstance(existing, RendererTraceFilter) for existing in renderer_logger.filters):
        renderer_logger.addFilter(_trace_filter)
    for handler in logging.getLogger().handlers:
        if not any(isinstance(existing, RendererTraceFilter) for existing in handler.filters):
            handler.addFilter(_trace_filter)

    if not _log_factory_installed:
        prev_factory = logging.getLogRecordFactory()

        def _trace_record_factory(*args, **kwargs):
            record = prev_factory(*args, **kwargs)
            if record.name == "resumeiq.renderer" or record.name.startswith("resumeiq.renderer."):
                _trace_filter.filter(record)
            return record

        logging.setLogRecordFactory(_trace_record_factory)
        _log_factory_installed = True
