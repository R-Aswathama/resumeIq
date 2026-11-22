"""SQLAlchemy model for a stored analysis / readiness report."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Analysis(Base):
    __tablename__ = "analyses"
    __table_args__ = (
        Index("ix_analyses_user_id_created_at", "user_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)

    # Nullable until the private-by-default authentication cutover purges
    # legacy anonymous reports and makes ownership mandatory.
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=True)

    candidate_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    target_company: Mapped[str | None] = mapped_column(String(200), nullable=True)
    target_role: Mapped[str | None] = mapped_column(String(200), nullable=True)

    resume_filename: Mapped[str | None] = mapped_column(String(400), nullable=True)
    resume_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    overall_match: Mapped[int | None] = mapped_column(Integer, nullable=True)
    provider: Mapped[str | None] = mapped_column(String(50), nullable=True)
    # User-defined workspace tags for searching and organizing reports.
    tags: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)

    # Full AnalysisResult payload as JSON (JSONB on Postgres).
    result: Mapped[dict] = mapped_column(JSON, nullable=False)
