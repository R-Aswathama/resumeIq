"""Owner-scoped structured resume source and explicitly saved editor state."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ResumeDocument(Base):
    __tablename__ = "resume_documents"
    __table_args__ = (
        UniqueConstraint("analysis_id", name="uq_resume_documents_analysis_id"),
        Index("ix_resume_documents_user_id_updated_at", "user_id", "updated_at"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    analysis_id: Mapped[str | None] = mapped_column(
        ForeignKey("analyses.id", ondelete="CASCADE"),
        nullable=True,
    )
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    source_data: Mapped[dict] = mapped_column(JSON, nullable=False)
    proposals: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    saved_data: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    saved_decisions: Mapped[list | None] = mapped_column(JSON, nullable=True)
    cover_letter: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Workspace-only label. It never changes the candidate name inside the resume.
    display_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # User-defined workspace tags for searching and organizing drafts.
    tags: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)

    template_version: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="standard-v2",
    )
    template_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    style_options: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utcnow,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=_utcnow,
        onupdate=_utcnow,
    )
