"""Add structured records, coding platform sync, and topic mastery JSON columns to career_vaults.

Revision ID: 20261124_0016
Revises: 20261122_0015
Create Date: 2026-11-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261124_0016"
down_revision: Union[str, None] = "20261122_0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("career_vaults", sa.Column("records_json", sa.JSON(), nullable=True))
    op.add_column("career_vaults", sa.Column("platforms_json", sa.JSON(), nullable=True))
    op.add_column("career_vaults", sa.Column("topic_mastery_json", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("career_vaults", "topic_mastery_json")
    op.drop_column("career_vaults", "platforms_json")
    op.drop_column("career_vaults", "records_json")
