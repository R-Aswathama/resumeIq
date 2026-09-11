"""Application configuration loaded from environment / .env."""
from __future__ import annotations

from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

    # App
    app_name: str = "TryResumeIQ"
    environment: str = "development"
    cors_origins: str = "http://localhost:5173,http://localhost:8080"

    # Database
    database_url: str = "sqlite:///./resumeiq.db"
    database_pool_size: int = 5
    database_max_overflow: int = 2
    database_pool_timeout_seconds: int = 30
    database_pool_recycle_seconds: int = 1800

    # Authentication stays disabled until Entra External ID configuration and
    # the explicit private-by-default cutover are complete.
    auth_enforcement_mode: Literal["disabled", "observe", "required"] = "disabled"
    auth_session_ttl_hours: int = 168
    auth_login_transaction_ttl_minutes: int = 10
    auth_session_cookie_name: str = "resumeiq_session"
    auth_csrf_cookie_name: str = "resumeiq_csrf"
    auth_login_transaction_cookie_name: str = "resumeiq_login"
    auth_trusted_origins: str = "http://localhost:5173,http://localhost:8080,https://tryresumeiq.com,https://www.tryresumeiq.com"
    auth_authority: str | None = None
    auth_expected_issuer: str | None = None
    auth_client_id: str | None = None
    auth_client_secret: SecretStr | None = None
    auth_redirect_uri: str | None = None
    auth_transaction_encryption_key: SecretStr | None = None
    # MSAL supplies openid, profile, and offline_access automatically. Passing
    # them explicitly causes MSAL's authorization-code flow to reject the request.
    auth_scopes: str = "email"
    report_share_ttl_hours: int = 24

    # Resume editor remains additive and unavailable until its renderer and UI
    # have passed the test-environment rollout.
    resume_editor_enabled: bool = False
    flexible_resume_builder_enabled: bool = False
    resume_template_gallery_enabled: bool = False
    resume_style_panel_enabled: bool = False
    cover_letter_enabled: bool = False
    resume_renderer_url: str | None = None
    resume_renderer_timeout_seconds: int = 25

    # AI provider
    llm_provider: str = "auto"  # auto | azure_openai | mock
    azure_openai_endpoint: str | None = None
    azure_openai_api_key: str | None = None  # optional; leave blank to use keyless Entra ID auth
    azure_openai_deployment: str = "gpt-5.4-mini"
    azure_openai_api_version: str = "2024-10-21"
    azure_openai_scope: str = "https://cognitiveservices.azure.com/.default"
    # Caps tokens the model may generate per analysis, which bounds the per-request
    # rate-limit reservation. Raise only if reports get truncated.
    azure_openai_max_output_tokens: int = 16000
    # The quality evaluator is additive: a timeout must leave the primary
    # report available and visibly unverified rather than blocking applicants.
    suggestion_evaluation_timeout_seconds: int = 12
    requirement_evidence_enabled: bool = True
    hybrid_evidence_mode: Literal["off", "shadow", "active"] = "off"
    azure_openai_embedding_deployment: str | None = None
    hybrid_evidence_timeout_seconds: float = Field(default=8, gt=0, le=30)
    # An initial retrieval floor, not a calibrated confidence or hiring score.
    hybrid_evidence_min_similarity: float = Field(default=0.65, ge=0, le=1)

    # Limits
    max_upload_mb: int = 10
    rate_limit_max: int = 20  # max /analyze requests per window per client IP
    rate_limit_window_seconds: int = 60
    resume_render_rate_limit_max: int = 30
    resume_render_rate_limit_window_seconds: int = 60
    feedback_rate_limit_max: int = 5
    feedback_rate_limit_window_seconds: int = 3600
    # A shareable report link stays valid for this many hours, then expires.
    report_ttl_hours: int = 24

    # Monitoring (optional) — set to enable Azure Application Insights telemetry export.
    applicationinsights_connection_string: str | None = None

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def azure_openai_configured(self) -> bool:
        # An endpoint is sufficient: with an API key we use key auth, otherwise keyless (Entra ID).
        return bool(self.azure_openai_endpoint)

    @property
    def azure_openai_auth_mode(self) -> str:
        return "api_key" if self.azure_openai_api_key else "entra_id"

    @property
    def auth_enforcement_required(self) -> bool:
        return self.auth_enforcement_mode == "required"

    @property
    def auth_provider_configured(self) -> bool:
        return all(
            (
                self.auth_authority,
                self.auth_expected_issuer,
                self.auth_client_id,
                self.auth_client_secret,
                self.auth_redirect_uri,
                self.auth_transaction_encryption_key,
            )
        )

    @property
    def auth_scope_list(self) -> list[str]:
        reserved_by_msal = {"openid", "profile", "offline_access"}
        return [
            scope
            for scope in self.auth_scopes.split()
            if scope and scope.lower() not in reserved_by_msal
        ]

    @property
    def auth_trusted_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.auth_trusted_origins.split(",") if origin.strip()]

    @model_validator(mode="after")
    def validate_resume_renderer_url(self) -> "Settings":
        if not self.resume_renderer_url:
            return self
        parsed = urlsplit(self.resume_renderer_url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("RESUME_RENDERER_URL must be an absolute HTTP(S) URL.")
        if parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError("RESUME_RENDERER_URL cannot contain credentials, a query, or a fragment.")
        if self.environment.lower() in {"production", "prod"}:
            hostname = parsed.hostname.lower()
            if parsed.scheme != "https" or ".internal." not in hostname or not hostname.endswith(".azurecontainerapps.io"):
                raise ValueError("Production RESUME_RENDERER_URL must be an internal Azure Container Apps HTTPS URL.")
        elif parsed.hostname.lower() not in {"localhost", "127.0.0.1", "::1"}:
            raise ValueError("Development RESUME_RENDERER_URL must use localhost.")
        return self

    @property
    def resume_renderer_configured(self) -> bool:
        return bool(self.resume_renderer_url)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
