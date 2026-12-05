"""Regression tests for the versioned database schema."""
from __future__ import annotations

import logging
import os
import sqlite3
import subprocess
import sys
from logging.config import fileConfig
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine

from app.migrations import run_migrations

BACKEND_ROOT = Path(__file__).resolve().parents[1]


def test_alembic_fileconfig_preserves_application_loggers():
    probe = logging.getLogger("resumeiq.test_probe")
    probe.disabled = False

    fileConfig(str(BACKEND_ROOT / "alembic.ini"), disable_existing_loggers=False)

    assert probe.disabled is False


def test_restoring_app_logger_level_does_not_affect_third_party_loggers():
    root = logging.getLogger()
    sqlalchemy_logger = logging.getLogger("sqlalchemy.engine")
    original_root_level, original_sqlalchemy_level = root.level, sqlalchemy_logger.level
    try:
        # Mirror alembic.ini's [logger_root] level = WARN, applied when migrations run.
        root.setLevel(logging.WARNING)

        # Mirror app.main's post-migration fix.
        app_logger = logging.getLogger("resumeiq")
        app_logger.disabled = False
        app_logger.setLevel(logging.INFO)

        assert root.level == logging.WARNING
        assert sqlalchemy_logger.getEffectiveLevel() == logging.WARNING
        assert logging.getLogger("resumeiq.request").getEffectiveLevel() == logging.INFO
    finally:
        root.setLevel(original_root_level)
        sqlalchemy_logger.setLevel(original_sqlalchemy_level)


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
        tables = {
            row[0]
            for row in database.execute("SELECT name FROM sqlite_master WHERE type = 'table'")
        }
        analysis_columns = {
            row[1]
            for row in database.execute("PRAGMA table_info(analyses)")
        }
        login_transaction_columns = {
            row[1]
            for row in database.execute("PRAGMA table_info(auth_login_transactions)")
        }
        resume_document_columns = {
            row[1]
            for row in database.execute("PRAGMA table_info(resume_documents)")
        }
        resume_document_not_null = {
            row[1]: row[3]
            for row in database.execute("PRAGMA table_info(resume_documents)")
        }
        resume_document_defaults = {
            row[1]: row[4]
            for row in database.execute("PRAGMA table_info(resume_documents)")
        }
        feedback_columns = {
            row[1]
            for row in database.execute("PRAGMA table_info(feedback_submissions)")
        }
        suggestion_feedback_columns = {
            row[1]
            for row in database.execute("PRAGMA table_info(suggestion_feedback)")
        }
        indexes = {
            row[0]
            for row in database.execute("SELECT name FROM sqlite_master WHERE type = 'index'")
        }
        analysis_foreign_keys = {
            (row[3], row[2], row[4])
            for row in database.execute("PRAGMA foreign_key_list(analyses)")
        }
        resume_document_foreign_keys = {
            (row[3], row[2], row[4])
            for row in database.execute("PRAGMA foreign_key_list(resume_documents)")
        }
        feedback_foreign_keys = {
            (row[3], row[2], row[4])
            for row in database.execute("PRAGMA foreign_key_list(feedback_submissions)")
        }
        suggestion_feedback_foreign_keys = {
            (row[3], row[2], row[4])
            for row in database.execute("PRAGMA foreign_key_list(suggestion_feedback)")
        }
        career_vault_columns = {
            row[1]
            for row in database.execute("PRAGMA table_info(career_vaults)")
        }
        career_vault_foreign_keys = {
            (row[3], row[2], row[4])
            for row in database.execute("PRAGMA foreign_key_list(career_vaults)")
        }

    assert revision == ("20261128_0017",)
    assert {
        "analyses",
        "users",
        "auth_sessions",
        "auth_login_transactions",
        "report_share_links",
        "resume_documents",
        "feedback_submissions",
        "suggestion_feedback",
        "career_vaults",
        "vault_document_imports",
        "guest_activity_events",
    } <= tables
    assert "user_id" in analysis_columns
    assert "resume_text" in analysis_columns
    assert "tags" in analysis_columns
    assert "flow_ciphertext" in login_transaction_columns
    assert "browser_binding_digest" in login_transaction_columns
    assert {
        "source_data",
        "proposals",
        "saved_data",
        "saved_decisions",
        "template_id",
        "style_options",
        "cover_letter",
        "display_name",
        "tags",
        "version",
    } <= resume_document_columns
    assert {"user_id", "category", "message", "contact_email", "page_path", "status", "created_at"} <= feedback_columns
    assert {"analysis_id", "user_id", "suggestion_id", "action", "edited_text_length", "created_at"} <= suggestion_feedback_columns
    assert {
        "id",
        "user_id",
        "raw_content",
        "records_json",
        "platforms_json",
        "topic_mastery_json",
        "created_at",
        "updated_at",
    } <= career_vault_columns
    assert resume_document_not_null["analysis_id"] == 0
    assert resume_document_defaults["template_version"] == "'standard-v2'"
    assert {
        "ix_analyses_created_at",
        "ix_analyses_user_id_created_at",
        "ix_resume_documents_user_id_updated_at",
        "ix_feedback_submissions_created_at",
        "ix_feedback_submissions_user_id_created_at",
        "ix_suggestion_feedback_analysis_id_created_at",
        "ix_suggestion_feedback_action_created_at",
        "ix_users_email",
        "ix_career_vaults_user_id",
        "ix_career_vaults_updated_at",
    } <= indexes
    assert ("user_id", "users", "id") in analysis_foreign_keys
    assert ("analysis_id", "analyses", "id") in resume_document_foreign_keys
    assert ("user_id", "users", "id") in resume_document_foreign_keys
    assert ("user_id", "users", "id") in feedback_foreign_keys
    assert ("analysis_id", "analyses", "id") in suggestion_feedback_foreign_keys
    assert ("user_id", "users", "id") in suggestion_feedback_foreign_keys
    assert ("user_id", "users", "id") in career_vault_foreign_keys


def test_local_legacy_sqlite_schema_is_stamped_then_upgraded(tmp_path):
    database_path = tmp_path / "legacy.db"
    engine = create_engine(f"sqlite:///{database_path}")
    config = Config(str(BACKEND_ROOT / "alembic.ini"))

    with engine.connect() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "20260713_0001")
        connection.exec_driver_sql("DROP TABLE alembic_version")
        connection.commit()

    run_migrations(engine)

    with sqlite3.connect(database_path) as database:
        revision = database.execute("SELECT version_num FROM alembic_version").fetchone()
        analysis_columns = {row[1] for row in database.execute("PRAGMA table_info(analyses)")}
        tables = {
            row[0]
            for row in database.execute("SELECT name FROM sqlite_master WHERE type = 'table'")
        }

    assert revision == ("20261128_0017",)
    assert "user_id" in analysis_columns
    assert "resume_text" in analysis_columns
    assert "tags" in analysis_columns
    assert "resume_documents" in tables
    assert "feedback_submissions" in tables
    assert "suggestion_feedback" in tables
    assert "career_vaults" in tables
    assert "guest_activity_events" in tables


def test_template_default_migration_preserves_existing_resume_versions(tmp_path):
    database_path = tmp_path / "template-default.db"
    engine = create_engine(f"sqlite:///{database_path}")
    config = Config(str(BACKEND_ROOT / "alembic.ini"))

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "20260801_0007")
        connection.exec_driver_sql(
            "INSERT INTO users (id, issuer, subject, is_active, created_at, updated_at) "
            "VALUES ('user-1', 'issuer', 'subject', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        )
        connection.exec_driver_sql(
            "INSERT INTO resume_documents "
            "(id, analysis_id, user_id, source_data, proposals, template_version, version, created_at, updated_at) "
            "VALUES ('resume-v1', NULL, 'user-1', '{}', '[]', 'standard-v1', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        )
        command.upgrade(config, "head")
        connection.exec_driver_sql(
            "INSERT INTO resume_documents "
            "(id, analysis_id, user_id, source_data, proposals, version, created_at, updated_at) "
            "VALUES ('resume-v2', NULL, 'user-1', '{}', '[]', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        )

    with sqlite3.connect(database_path) as database:
        versions = dict(
            database.execute(
                "SELECT id, template_version FROM resume_documents ORDER BY id"
            ).fetchall()
        )

    assert versions == {"resume-v1": "standard-v1", "resume-v2": "standard-v2"}


def test_presentation_migration_does_not_backfill_existing_resumes(tmp_path):
    database_path = tmp_path / "presentation-foundation.db"
    engine = create_engine(f"sqlite:///{database_path}")
    config = Config(str(BACKEND_ROOT / "alembic.ini"))

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "20260808_0008")
        connection.exec_driver_sql(
            "INSERT INTO users (id, issuer, subject, is_active, created_at, updated_at) "
            "VALUES ('user-1', 'issuer', 'subject', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        )
        connection.exec_driver_sql(
            "INSERT INTO resume_documents "
            "(id, analysis_id, user_id, source_data, proposals, template_version, version, created_at, updated_at) "
            "VALUES ('resume-legacy', NULL, 'user-1', '{}', '[]', 'standard-v1', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        )
        command.upgrade(config, "head")

    with sqlite3.connect(database_path) as database:
        row = database.execute(
            "SELECT template_version, template_id, style_options FROM resume_documents "
            "WHERE id = 'resume-legacy'"
        ).fetchone()

    assert row == ("standard-v1", None, None)


def test_presentation_migration_downgrade_and_reupgrade_preserve_resume(tmp_path):
    database_path = tmp_path / "presentation-roundtrip.db"
    engine = create_engine(f"sqlite:///{database_path}")
    config = Config(str(BACKEND_ROOT / "alembic.ini"))

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")
        connection.exec_driver_sql(
            "INSERT INTO users (id, issuer, subject, is_active, created_at, updated_at) "
            "VALUES ('user-1', 'issuer', 'subject', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        )
        connection.exec_driver_sql(
            "INSERT INTO resume_documents "
            "(id, analysis_id, user_id, source_data, proposals, template_version, version, created_at, updated_at) "
            "VALUES ('resume-legacy', NULL, 'user-1', '{}', '[]', 'standard-v1', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        )
        command.downgrade(config, "20260808_0008")

    with sqlite3.connect(database_path) as database:
        downgraded_columns = {
            row[1] for row in database.execute("PRAGMA table_info(resume_documents)")
        }
        downgraded_version = database.execute(
            "SELECT template_version FROM resume_documents WHERE id = 'resume-legacy'"
        ).fetchone()

    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "head")

    with sqlite3.connect(database_path) as database:
        upgraded_columns = {
            row[1] for row in database.execute("PRAGMA table_info(resume_documents)")
        }
        upgraded_row = database.execute(
            "SELECT template_version, template_id, style_options FROM resume_documents "
            "WHERE id = 'resume-legacy'"
        ).fetchone()

    assert {"template_id", "style_options"}.isdisjoint(downgraded_columns)
    assert downgraded_version == ("standard-v1",)
    assert {"template_id", "style_options"} <= upgraded_columns
    assert upgraded_row == ("standard-v1", None, None)
