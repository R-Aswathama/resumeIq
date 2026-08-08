"""Default new resume documents to standard-v2.

Revision ID: 20260808_0008
Revises: 20260801_0007
Create Date: 2026-08-08
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260808_0008"
down_revision: Union[str, None] = "20260801_0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.alter_column(
            "template_version",
            existing_type=sa.String(length=40),
            existing_nullable=False,
            server_default="standard-v2",
        )


def downgrade() -> None:
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.alter_column(
            "template_version",
            existing_type=sa.String(length=40),
            existing_nullable=False,
            server_default="standard-v1",
        )
