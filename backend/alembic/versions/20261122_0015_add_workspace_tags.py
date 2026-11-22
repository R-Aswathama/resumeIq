"""Add workspace tags JSON columns to resume_documents and analyses.

Revision ID: 20261122_0015
Revises: 20261020_0014
Create Date: 2026-11-22
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261122_0015"
down_revision: Union[str, None] = "20261020_0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("resume_documents", sa.Column("tags", sa.JSON(), nullable=True))
    op.add_column("analyses", sa.Column("tags", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("analyses", "tags")
    op.drop_column("resume_documents", "tags")
