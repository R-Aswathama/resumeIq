"""Versioned schema migration support for PostgreSQL deployments."""
from __future__ import annotations

import logging
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, inspect, text

from app.database import engine

logger = logging.getLogger("resumeiq.migrations")

_MIGRATION_LOCK_ID = 2026071301
_ALEMBIC_CONFIG = Path(__file__).resolve().parents[1] / "alembic.ini"


def _sqlite_legacy_schema_needs_stamp(connection) -> bool:
    """Detect the pre-Alembic local SQLite schema created by earlier app versions."""
    inspector = inspect(connection)
    if not inspector.has_table("analyses"):
        return False
    if not inspector.has_table("alembic_version"):
        return True
    return connection.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).scalar_one_or_none() is None


def _upgrade(config: Config, connection, dialect_name: str) -> None:
    config.attributes["connection"] = connection
    if dialect_name == "sqlite" and _sqlite_legacy_schema_needs_stamp(connection):
        # Earlier local versions used Base.metadata.create_all(). Their analyses
        # table matches the first revision, so stamp it before applying later
        # additive migrations instead of trying to recreate it.
        command.stamp(config, "20260713_0001")
    command.upgrade(config, "head")


def run_migrations(target_engine: Engine | None = None) -> None:
    """Apply pending schema migrations for PostgreSQL and local SQLite.

    The advisory lock prevents simultaneous Container App replicas from running
    the same migration during a rollout. A migration error deliberately aborts
    startup so the revision never receives traffic on an unknown schema. SQLite
    has no equivalent advisory lock and is used only for local single-process
    development.
    """
    migration_engine = target_engine or engine
    dialect_name = migration_engine.dialect.name
    if dialect_name not in {"postgresql", "sqlite"}:
        raise RuntimeError(f"Alembic migrations require PostgreSQL or SQLite, got {dialect_name!r}.")

    config = Config(str(_ALEMBIC_CONFIG))
    with migration_engine.connect() as connection:
        if dialect_name == "postgresql":
            connection.execute(text("SELECT pg_advisory_lock(:lock_id)"), {"lock_id": _MIGRATION_LOCK_ID})
            connection.commit()
            try:
                _upgrade(config, connection, dialect_name)
            finally:
                connection.execute(text("SELECT pg_advisory_unlock(:lock_id)"), {"lock_id": _MIGRATION_LOCK_ID})
                connection.commit()
        else:
            _upgrade(config, connection, dialect_name)
            # SQLite DDL may be non-transactional, but Alembic's version-table
            # update is still DML and must be committed before this connection
            # closes. Otherwise a local database can keep the old schema with
            # an empty alembic_version table.
            connection.commit()

    logger.info("Database migrations are current.")