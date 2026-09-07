"""Add privacy-conscious evaluated-suggestion feedback signals.

Revision ID: 20260906_0011
Revises: 20260815_0010
Create Date: 2026-09-06
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260906_0011"
down_revision: Union[str, None] = "20260815_0010"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "suggestion_feedback",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("analysis_id", sa.String(length=32), nullable=False),
        sa.Column("user_id", sa.String(length=32), nullable=False),
        sa.Column("suggestion_id", sa.String(length=96), nullable=False),
        sa.Column("action", sa.String(length=20), nullable=False),
        sa.Column("edited_text_length", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["analysis_id"], ["analyses.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_suggestion_feedback_analysis_id_created_at",
        "suggestion_feedback",
        ["analysis_id", "created_at"],
        unique=False,
    )
    op.create_index(
        "ix_suggestion_feedback_action_created_at",
        "suggestion_feedback",
        ["action", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_suggestion_feedback_action_created_at", table_name="suggestion_feedback")
    op.drop_index("ix_suggestion_feedback_analysis_id_created_at", table_name="suggestion_feedback")
    op.drop_table("suggestion_feedback")
