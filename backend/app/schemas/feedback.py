"""Public request and receipt schemas for product feedback."""
from __future__ import annotations

from datetime import datetime
import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


_DYNAMIC_PAGE_PATHS = (
    (re.compile(r"^/report/[^/]+/resume$"), "/report/:id/resume"),
    (re.compile(r"^/report/[^/]+$"), "/report/:id"),
    (re.compile(r"^/resume/[^/]+$"), "/resume/:id"),
    (re.compile(r"^/showcase/[^/]+$"), "/showcase/:token"),
    (re.compile(r"^/share/[^/]+$"), "/share/:token"),
)


class FeedbackCreateRequest(BaseModel):
    category: Literal["idea", "problem", "other"]
    message: str = Field(min_length=10, max_length=2000)
    contact_email: str | None = Field(default=None, max_length=320)
    page_path: str | None = Field(default=None, max_length=512)

    @field_validator("message")
    @classmethod
    def normalize_message(cls, value: str) -> str:
        normalized = value.strip()
        if len(normalized) < 10:
            raise ValueError("Feedback must be at least 10 characters.")
        return normalized

    @field_validator("contact_email")
    @classmethod
    def validate_contact_email(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        normalized = value.strip().lower()
        local, separator, domain = normalized.rpartition("@")
        if not separator or not local or "." not in domain or domain.startswith(".") or domain.endswith("."):
            raise ValueError("Enter a valid email address.")
        return normalized

    @field_validator("page_path")
    @classmethod
    def validate_page_path(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        normalized = value.strip()
        if not normalized.startswith("/") or "\r" in normalized or "\n" in normalized:
            raise ValueError("Page path must be a relative application path.")
        for pattern, template in _DYNAMIC_PAGE_PATHS:
            if pattern.fullmatch(normalized):
                return template
        return normalized


class FeedbackSubmissionResponse(BaseModel):
    id: str
    created_at: datetime


class SuggestionFeedbackCreateRequest(BaseModel):
    suggestion_id: str = Field(min_length=1, max_length=96, pattern=r"^[a-z0-9-]+$")
    action: Literal["accepted", "rejected", "edited", "ignored", "incorrect"]
    edited_text: str | None = Field(default=None, max_length=1600)

    @model_validator(mode="after")
    def require_edit_text_for_edit_action(self) -> "SuggestionFeedbackCreateRequest":
        if self.action == "edited" and not (self.edited_text and self.edited_text.strip()):
            raise ValueError("Describe the edit so we can record its size without saving its contents.")
        if self.action != "edited" and self.edited_text is not None:
            raise ValueError("edited_text is only allowed when action is edited.")
        return self


class SuggestionFeedbackResponse(BaseModel):
    id: str
    created_at: datetime
