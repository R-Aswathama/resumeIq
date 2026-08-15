"""Add a saved cover letter to resume documents.

Revision ID: 20260815_0010
Revises: 20260813_0009
Create Date: 2026-08-15
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260815_0010"
down_revision: Union[str, None] = "20260813_0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.add_column(sa.Column("cover_letter", sa.Text(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.drop_column("cover_letter")
