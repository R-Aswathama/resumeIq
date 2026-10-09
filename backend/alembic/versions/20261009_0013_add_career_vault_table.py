"""Add career_vaults table for storing user career journey notes.

Revision ID: 20261009_0013
Revises: 20261009_0012
Create Date: 2026-10-09
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261009_0013"
down_revision: Union[str, None] = "20261009_0012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "career_vaults",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("user_id", sa.String(length=32), nullable=False),
        sa.Column("raw_content", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_career_vaults_user_id"),
    )
    op.create_index(
        "ix_career_vaults_user_id",
        "career_vaults",
        ["user_id"],
        unique=True,
    )
    op.create_index(
        "ix_career_vaults_updated_at",
        "career_vaults",
        ["updated_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_career_vaults_updated_at", table_name="career_vaults")
    op.drop_index("ix_career_vaults_user_id", table_name="career_vaults")
    op.drop_table("career_vaults")
