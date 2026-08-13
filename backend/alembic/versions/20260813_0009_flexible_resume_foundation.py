"""Add nullable resume presentation metadata.

Revision ID: 20260813_0009
Revises: 20260808_0008
Create Date: 2026-08-13
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260813_0009"
down_revision: Union[str, None] = "20260808_0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.add_column(sa.Column("template_id", sa.String(length=40), nullable=True))
        batch_op.add_column(sa.Column("style_options", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.drop_column("style_options")
        batch_op.drop_column("template_id")