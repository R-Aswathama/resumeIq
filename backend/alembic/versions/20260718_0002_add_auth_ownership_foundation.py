"""Add user ownership and hosted-authentication persistence foundations.

Revision ID: 20260718_0002
Revises: 20260713_0001
Create Date: 2026-07-18
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260718_0002"
down_revision: Union[str, None] = "20260713_0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _sqlite_has_table(bind, table_name: str) -> bool:
    return sa.inspect(bind).has_table(table_name)


def _sqlite_has_column(bind, table_name: str, column_name: str) -> bool:
    return any(column["name"] == column_name for column in sa.inspect(bind).get_columns(table_name))


def _sqlite_has_index(bind, table_name: str, index_name: str) -> bool:
    return any(index["name"] == index_name for index in sa.inspect(bind).get_indexes(table_name))


def upgrade() -> None:
    bind = op.get_bind()
    legacy_sqlite = bind.dialect.name == "sqlite"

    if not legacy_sqlite or not _sqlite_has_table(bind, "users"):
        op.create_table(
            "users",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("issuer", sa.String(length=500), nullable=False),
            sa.Column("subject", sa.String(length=500), nullable=False),
            sa.Column("email", sa.String(length=320), nullable=True),
            sa.Column("display_name", sa.String(length=200), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("issuer", "subject", name="uq_users_issuer_subject"),
        )
    if not legacy_sqlite or not _sqlite_has_index(bind, "users", "ix_users_email"):
        op.create_index("ix_users_email", "users", ["email"], unique=False)

    analyses_need_user_id = not legacy_sqlite or not _sqlite_has_column(bind, "analyses", "user_id")
    analyses_need_owner_index = not legacy_sqlite or not _sqlite_has_index(bind, "analyses", "ix_analyses_user_id_created_at")
    if analyses_need_user_id or analyses_need_owner_index:
        with op.batch_alter_table("analyses") as batch_op:
            if analyses_need_user_id:
                batch_op.add_column(sa.Column("user_id", sa.String(length=32), nullable=True))
                batch_op.create_foreign_key("fk_analyses_user_id_users", "users", ["user_id"], ["id"], ondelete="CASCADE")
            if analyses_need_owner_index:
                batch_op.create_index("ix_analyses_user_id_created_at", ["user_id", "created_at"], unique=False)

    if not legacy_sqlite or not _sqlite_has_table(bind, "auth_sessions"):
        op.create_table(
            "auth_sessions",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("user_id", sa.String(length=32), nullable=False),
            sa.Column("token_digest", sa.String(length=64), nullable=False),
            sa.Column("csrf_token_digest", sa.String(length=64), nullable=False),
            sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("token_digest"),
        )
    if not legacy_sqlite or not _sqlite_has_index(bind, "auth_sessions", "ix_auth_sessions_user_id_expires_at"):
        op.create_index("ix_auth_sessions_user_id_expires_at", "auth_sessions", ["user_id", "expires_at"], unique=False)
    if not legacy_sqlite or not _sqlite_has_index(bind, "auth_sessions", "ix_auth_sessions_expires_at"):
        op.create_index("ix_auth_sessions_expires_at", "auth_sessions", ["expires_at"], unique=False)

    if not legacy_sqlite or not _sqlite_has_table(bind, "auth_login_transactions"):
        op.create_table(
            "auth_login_transactions",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("state_digest", sa.String(length=64), nullable=False),
            sa.Column("flow_ciphertext", sa.String(length=8192), nullable=False),
            sa.Column("return_path", sa.String(length=512), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("state_digest"),
        )
    if not legacy_sqlite or not _sqlite_has_index(bind, "auth_login_transactions", "ix_auth_login_transactions_expires_at"):
        op.create_index("ix_auth_login_transactions_expires_at", "auth_login_transactions", ["expires_at"], unique=False)

    if not legacy_sqlite or not _sqlite_has_table(bind, "report_share_links"):
        op.create_table(
            "report_share_links",
            sa.Column("id", sa.String(length=32), nullable=False),
            sa.Column("analysis_id", sa.String(length=32), nullable=False),
            sa.Column("token_digest", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(["analysis_id"], ["analyses.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("token_digest"),
        )
    if not legacy_sqlite or not _sqlite_has_index(bind, "report_share_links", "ix_report_share_links_analysis_id_expires_at"):
        op.create_index(
            "ix_report_share_links_analysis_id_expires_at",
            "report_share_links",
            ["analysis_id", "expires_at"],
            unique=False,
        )
    if not legacy_sqlite or not _sqlite_has_index(bind, "report_share_links", "ix_report_share_links_expires_at"):
        op.create_index("ix_report_share_links_expires_at", "report_share_links", ["expires_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_report_share_links_expires_at", table_name="report_share_links")
    op.drop_index("ix_report_share_links_analysis_id_expires_at", table_name="report_share_links")
    op.drop_table("report_share_links")

    op.drop_index("ix_auth_login_transactions_expires_at", table_name="auth_login_transactions")
    op.drop_table("auth_login_transactions")

    op.drop_index("ix_auth_sessions_expires_at", table_name="auth_sessions")
    op.drop_index("ix_auth_sessions_user_id_expires_at", table_name="auth_sessions")
    op.drop_table("auth_sessions")

    with op.batch_alter_table("analyses") as batch_op:
        batch_op.drop_index("ix_analyses_user_id_created_at")
        batch_op.drop_constraint("fk_analyses_user_id_users", type_="foreignkey")
        batch_op.drop_column("user_id")

    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")