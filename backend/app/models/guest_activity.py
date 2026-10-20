"""Guest / unauthenticated user activity event counter model."""
from __future__ import annotations

from datetime import datetime, timezone
import uuid

from sqlalchemy import DateTime, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class GuestActivityEvent(Base):
    __tablename__ = "guest_activity_events"
    __table_args__ = (
        Index("ix_guest_activity_events_created_at", "created_at"),
        Index("ix_guest_activity_events_event_type_created_at", "event_type", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=lambda: uuid.uuid4().hex)
    event_type: Mapped[str] = mapped_column(String(50), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
