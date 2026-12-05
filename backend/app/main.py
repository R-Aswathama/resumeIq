"""FastAPI application entrypoint."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from app import models  # noqa: F401 - ensure models are registered for migrations
from app.ai import ProviderContentFilterError, ProviderRateLimitError, ProviderUnavailableError
from app.api import api_router
from app.config import settings
from app.migrations import run_migrations
from app.observability import configure_monitoring
from app.request_limits import RequestBodyLimitMiddleware

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # All supported databases use versioned migrations. Local SQLite keeps its
    # zero-setup workflow and safely upgrades the legacy create_all schema.
    run_migrations()
    # alembic.ini's fileConfig resets the root logger to WARN; scope the fix to our
    # own namespace only, so unconfigured third-party loggers (e.g. sqlalchemy.engine,
    # which would start emitting raw SQL/parameters at INFO) stay exactly as before.
    app_logger = logging.getLogger("resumeiq")
    app_logger.disabled = False
    app_logger.setLevel(logging.INFO)

    # Drop any shareable reports that are past their TTL (best-effort).
    try:
        from app.database import SessionLocal
        from app.services.report_ttl import purge_expired

        with SessionLocal() as db:
            purge_expired(db)
    except Exception:  # pragma: no cover - non-fatal
        logging.getLogger("resumeiq").warning("Startup report purge failed", exc_info=True)

    provider = settings.llm_provider.lower()
    if provider == "auto":
        provider = "azure_openai" if settings.azure_openai_configured else "unconfigured"
    detail = f" ({settings.azure_openai_auth_mode})" if provider == "azure_openai" else ""
    logging.getLogger("resumeiq").info("AI provider active: %s%s", provider, detail)
    yield


# Hide the interactive API docs in production.
_is_prod = settings.environment.lower() in {"production", "prod"}
_CANONICAL_HOST = "tryresumeiq.com"
_WWW_HOST = f"www.{_CANONICAL_HOST}"
app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    lifespan=lifespan,
    docs_url=None if _is_prod else "/docs",
    redoc_url=None if _is_prod else "/redoc",
    openapi_url=None if _is_prod else "/openapi.json",
)

app.add_middleware(
    RequestBodyLimitMiddleware,
    max_upload_bytes=settings.max_upload_mb * 1024 * 1024,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "Retry-After",
        "X-Correlation-ID",
        "X-Request-ID",
        "X-JD-Fallback",
        "X-JD-Company",
        "X-JD-Role",
        "X-JD-Board",
    ],
)

# Request-id + structured request logging, and optional Azure Application Insights.
configure_monitoring(app)


@app.exception_handler(RequestValidationError)
async def invalid_request(_request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={"detail": [
            {"loc": error["loc"], "type": error["type"], "msg": "Invalid request value."}
            for error in exc.errors()[:20]
        ]},
    )


@app.exception_handler(ProviderUnavailableError)
async def provider_unavailable(_request: Request, exc: ProviderUnavailableError):
    return JSONResponse(status_code=503, content={"detail": str(exc)})


@app.exception_handler(ProviderRateLimitError)
async def provider_rate_limited(_request: Request, exc: ProviderRateLimitError):
    headers = {"Retry-After": str(exc.retry_after)} if exc.retry_after else None
    return JSONResponse(status_code=429, content={"detail": str(exc)}, headers=headers)


@app.exception_handler(ProviderContentFilterError)
async def provider_content_filtered(_request: Request, exc: ProviderContentFilterError):
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.middleware("http")
async def redirect_www_to_canonical_host(request: Request, call_next):
    """Keep a single public URL without changing local development behavior."""
    if _is_prod and request.url.hostname == _WWW_HOST:
        query = f"?{request.url.query}" if request.url.query else ""
        return RedirectResponse(f"https://{_CANONICAL_HOST}{request.url.path}{query}", status_code=308)
    return await call_next(request)


app.include_router(api_router, prefix="/api")


# Serve the built React SPA when it is bundled into the image (backend/static).
# Guarded by the file check so local dev and tests (no build present) are unaffected.
_STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

if (_STATIC_DIR / "index.html").is_file():
    _assets = _STATIC_DIR / "assets"
    if _assets.is_dir():
        app.mount("/assets", StaticFiles(directory=_assets), name="assets")

    @app.get("/{full_path:path}")
    async def spa(full_path: str) -> FileResponse:
        # /api/* is handled above; everything else falls back to the SPA shell so
        # client-side routes (e.g. /report/:id) work on a hard refresh.
        if full_path.startswith("api"):
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (_STATIC_DIR / full_path).resolve()
        if full_path and _STATIC_DIR in candidate.parents and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(_STATIC_DIR / "index.html")
else:
    @app.get("/")
    def root() -> dict:
        return {"name": settings.app_name, "health": "/api/health"}
