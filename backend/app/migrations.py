"""Versioned schema migration support for PostgreSQL deployments."""
from __future__ import annotations

import logging
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import text

from app.database import engine

logger = logging.getLogger("resumeiq.migrations")

_MIGRATION_LOCK_ID = 2026071301
_ALEMBIC_CONFIG = Path(__file__).resolve().parents[1] / "alembic.ini"


def run_migrations() -> None:
    """Apply pending PostgreSQL migrations once per rollout.

    The advisory lock prevents simultaneous Container App replicas from running
    the same migration during a rollout. A migration error deliberately aborts
    startup so the revision never receives traffic on an unknown schema.
    """
    if engine.dialect.name != "postgresql":
        raise RuntimeError(f"Alembic migrations require PostgreSQL, got {engine.dialect.name!r}.")

    config = Config(str(_ALEMBIC_CONFIG))
    with engine.connect() as connection:
        connection.execute(text("SELECT pg_advisory_lock(:lock_id)"), {"lock_id": _MIGRATION_LOCK_ID})
        connection.commit()
        try:
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
        finally:
            connection.execute(text("SELECT pg_advisory_unlock(:lock_id)"), {"lock_id": _MIGRATION_LOCK_ID})
            connection.commit()

    logger.info("Database migrations are current.")