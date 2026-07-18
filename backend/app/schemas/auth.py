"""Public API schemas for the server-side authentication boundary."""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class AuthenticatedUserResponse(BaseModel):
    id: str
    email: str | None = None
    display_name: str | None = None


class AuthStatusResponse(BaseModel):
    sign_in_available: bool
    enforcement_mode: str


class ReportShareLinkResponse(BaseModel):
    id: str
    created_at: datetime
    expires_at: datetime
    revoked_at: datetime | None = None


class CreatedReportShareLinkResponse(ReportShareLinkResponse):
    token: str