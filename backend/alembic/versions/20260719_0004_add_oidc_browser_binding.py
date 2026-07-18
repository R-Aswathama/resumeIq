"""Add a browser-session binding digest to OIDC login transactions.

Revision ID: 20260719_0004
Revises: 20260718_0003
Create Date: 2026-07-19
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260719_0004"
down_revision: Union[str, None] = "20260718_0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("auth_login_transactions")}
    if "browser_binding_digest" not in columns:
        op.add_column("auth_login_transactions", sa.Column("browser_binding_digest", sa.String(length=64), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("auth_login_transactions")}
    if "browser_binding_digest" in columns:
        op.drop_column("auth_login_transactions", "browser_binding_digest")