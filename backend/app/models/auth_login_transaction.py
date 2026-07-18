"""Single-use OAuth login transactions used to validate callback state."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AuthLoginTransaction(Base):
    __tablename__ = "auth_login_transactions"
    __table_args__ = (
        Index("ix_auth_login_transactions_expires_at", "expires_at"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    state_digest: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    # Browser-held random binding used only when a privacy setting suppresses
    # the short-lived transaction cookie on the hosted identity callback.
    browser_binding_digest: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # MSAL includes state, nonce, and PKCE verifier in its code-flow dictionary.
    # The entire transient flow is encrypted before it reaches PostgreSQL.
    flow_ciphertext: Mapped[str] = mapped_column(String(8192), nullable=False)
    return_path: Mapped[str] = mapped_column(String(512), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)