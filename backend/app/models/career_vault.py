"""User-scoped Career Vault for raw career journey, achievements, and brag sheets."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Index, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CareerVault(Base):
    __tablename__ = "career_vaults"
    __table_args__ = (
        UniqueConstraint("user_id", name="uq_career_vaults_user_id"),
        Index("ix_career_vaults_user_id", "user_id", unique=True),
        Index("ix_career_vaults_updated_at", "updated_at"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    raw_content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    records_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    platforms_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    topic_mastery_json: Mapped[dict[str, int] | None] = mapped_column(JSON, nullable=True)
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


class VaultDocumentImport(Base):
    __tablename__ = "vault_document_imports"

    vault_id: Mapped[str] = mapped_column(ForeignKey("career_vaults.id", ondelete="CASCADE"), primary_key=True)
    document_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
