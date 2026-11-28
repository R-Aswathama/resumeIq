"""Public API schemas for the server-side authentication boundary."""
from __future__ import annotations

from datetime import datetime, timezone

from pydantic import BaseModel, Field, field_validator


class AuthenticatedUserResponse(BaseModel):
    id: str
    email: str | None = None
    display_name: str | None = None


class AuthStatusResponse(BaseModel):
    sign_in_available: bool
    enforcement_mode: str
    resume_editor_available: bool = False
    flexible_resume_builder_available: bool = False
    resume_template_gallery_available: bool = False
    resume_style_panel_available: bool = False
    cover_letter_available: bool = False


class BrowserLoginCompletionRequest(BaseModel):
    state: str = Field(min_length=1, max_length=512)
    code: str = Field(min_length=1, max_length=8192)
    browser_binding: str = Field(min_length=32, max_length=512)


class BrowserLoginCompletionResponse(BaseModel):
    return_path: str


class ReportShareLinkResponse(BaseModel):
    id: str
    created_at: datetime
    expires_at: datetime
    revoked_at: datetime | None = None

    @field_validator("created_at", "expires_at", "revoked_at")
    @classmethod
    def utc_timestamp(cls, value: datetime | None) -> datetime | None:
        # SQLite returns UTC timestamps without their offset.
        return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value


class CreatedReportShareLinkResponse(ReportShareLinkResponse):
    token: str