"""Regression tests for the versioned database schema."""
from __future__ import annotations

import os
import sqlite3
import subprocess
import sys
from pathlib import Path


BACKEND_ROOT = Path(__file__).resolve().parents[1]


def test_initial_alembic_migration_creates_analysis_schema(tmp_path):
    database_path = tmp_path / "migration.db"
    environment = os.environ.copy()
    environment["DATABASE_URL"] = f"sqlite:///{database_path}"

    result = subprocess.run(
        [sys.executable, "-m", "alembic", "-c", "alembic.ini", "upgrade", "head"],
        cwd=BACKEND_ROOT,
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )

    assert result.returncode == 0, result.stderr

    with sqlite3.connect(database_path) as database:
        revision = database.execute("SELECT version_num FROM alembic_version").fetchone()
        table = database.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'analyses'"
        ).fetchone()
        expiry_index = database.execute(
            "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'ix_analyses_created_at'"
        ).fetchone()

    assert revision == ("20260713_0001",)
    assert table == ("analyses",)
    assert expiry_index == ("ix_analyses_created_at",)