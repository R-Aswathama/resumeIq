"""Add a workspace-only name for standalone resumes.

Revision ID: 20260907_0011
Revises: 20260906_0011
Create Date: 2026-09-07
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260907_0011"
down_revision: Union[str, None] = "20260906_0011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.add_column(sa.Column("display_name", sa.String(length=120), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.drop_column("display_name")
