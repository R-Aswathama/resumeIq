"""Add persisted product feedback submissions.

Revision ID: 20260801_0007
Revises: 20260720_0006
Create Date: 2026-08-01
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260801_0007"
down_revision: Union[str, None] = "20260720_0006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "feedback_submissions",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("user_id", sa.String(length=32), nullable=True),
        sa.Column("category", sa.String(length=20), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("contact_email", sa.String(length=320), nullable=True),
        sa.Column("page_path", sa.String(length=512), nullable=True),
        sa.Column("status", sa.String(length=20), server_default="new", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_feedback_submissions_created_at",
        "feedback_submissions",
        ["created_at"],
        unique=False,
    )
    op.create_index(
        "ix_feedback_submissions_user_id_created_at",
        "feedback_submissions",
        ["user_id", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_feedback_submissions_user_id_created_at", table_name="feedback_submissions")
    op.drop_index("ix_feedback_submissions_created_at", table_name="feedback_submissions")
    op.drop_table("feedback_submissions")