"""Meta endpoints: health check and supported company profiles."""
from __future__ import annotations

from fastapi import APIRouter

from app.config import settings
from app.services.knowledge import COMPANY_PROFILES

router = APIRouter(tags=["meta"])


@router.get("/health")
def health() -> dict:
    provider = settings.llm_provider.lower()
    if provider == "auto":
        provider = "azure_openai" if settings.azure_openai_configured else "unconfigured"
    info = {
        "status": "ok",
        "app": settings.app_name,
        "environment": settings.environment,
        "llm_provider": provider,
        "resume_editor": {
            "enabled": settings.resume_editor_enabled,
            "renderer_configured": settings.resume_renderer_configured,
        },
    }
    if provider == "azure_openai":
        info["azure_openai"] = {
            "endpoint_set": bool(settings.azure_openai_endpoint),
            "deployment": settings.azure_openai_deployment,
            "auth_mode": settings.azure_openai_auth_mode,
        }
    return info


@router.get("/companies")
def companies() -> list[dict]:
    return [
        {
            "name": name,
            "dimensions": profile.get("dimensions", []),
            "values": profile.get("values", []),
        }
        for name, profile in COMPANY_PROFILES.items()
    ]
