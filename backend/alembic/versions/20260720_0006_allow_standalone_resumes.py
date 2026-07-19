"""Allow private resume documents without a readiness report.

Revision ID: 20260720_0006
Revises: 20260720_0005
Create Date: 2026-07-20
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260720_0006"
down_revision: Union[str, None] = "20260720_0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.alter_column(
            "analysis_id",
            existing_type=sa.String(length=32),
            nullable=True,
        )


def downgrade() -> None:
    standalone_count = op.get_bind().execute(
        sa.text("SELECT COUNT(*) FROM resume_documents WHERE analysis_id IS NULL")
    ).scalar_one()
    if standalone_count:
        raise RuntimeError(
            "Cannot downgrade while standalone resumes exist; export or remove them first."
        )
    with op.batch_alter_table("resume_documents") as batch_op:
        batch_op.alter_column(
            "analysis_id",
            existing_type=sa.String(length=32),
            nullable=False,
        )