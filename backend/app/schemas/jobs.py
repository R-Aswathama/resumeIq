"""Schemas for job extraction and parsing."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, HttpUrl


class JobUrlParseRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    url: HttpUrl = Field(..., description="Target job posting URL (e.g. LinkedIn, Greenhouse, Lever).")


class ParsedJobResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str | None = Field(default=None, description="Job title, if detected.")
    company: str | None = Field(default=None, description="Hiring company name, if detected.")
    description: str = Field(..., description="Extracted plain-text job description.")
    source_url: str = Field(..., description="Canonical source URL of the job.")
