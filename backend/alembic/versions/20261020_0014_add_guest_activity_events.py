"""Add guest_activity_events table for tracking unauthenticated activity counters.

Revision ID: 20261020_0014
Revises: 20261009_0013
Create Date: 2026-10-20
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261020_0014"
down_revision: Union[str, None] = "20261009_0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "guest_activity_events",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("event_type", sa.String(length=50), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_guest_activity_events_created_at",
        "guest_activity_events",
        ["created_at"],
        unique=False,
    )
    op.create_index(
        "ix_guest_activity_events_event_type_created_at",
        "guest_activity_events",
        ["event_type", "created_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_guest_activity_events_event_type_created_at", table_name="guest_activity_events")
    op.drop_index("ix_guest_activity_events_created_at", table_name="guest_activity_events")
    op.drop_table("guest_activity_events")
