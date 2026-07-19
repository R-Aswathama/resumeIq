"""Replace transient split PKCE fields with encrypted MSAL flow storage.

Revision ID: 20260718_0003
Revises: 20260718_0002
Create Date: 2026-07-18
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260718_0003"
down_revision: Union[str, None] = "20260718_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    columns = {column["name"] for column in sa.inspect(bind).get_columns("auth_login_transactions")}
    if "flow_ciphertext" in columns:
        return

    # Login transactions are short-lived, single-use, and were not active before
    # hosted sign-in was introduced. Clearing them is safer than retaining raw
    # PKCE material in a shape the callback can no longer validate.
    op.execute("DELETE FROM auth_login_transactions")
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("auth_login_transactions") as batch_op:
            batch_op.drop_column("nonce_digest")
            batch_op.drop_column("pkce_verifier_ciphertext")
            batch_op.add_column(sa.Column("flow_ciphertext", sa.String(length=8192), nullable=False))
    else:
        op.drop_column("auth_login_transactions", "nonce_digest")
        op.drop_column("auth_login_transactions", "pkce_verifier_ciphertext")
        op.add_column("auth_login_transactions", sa.Column("flow_ciphertext", sa.String(length=8192), nullable=False))


def downgrade() -> None:
    bind = op.get_bind()
    op.execute("DELETE FROM auth_login_transactions")
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table("auth_login_transactions") as batch_op:
            batch_op.drop_column("flow_ciphertext")
            batch_op.add_column(sa.Column("nonce_digest", sa.String(length=64), nullable=False))
            batch_op.add_column(sa.Column("pkce_verifier_ciphertext", sa.String(length=1024), nullable=False))
    else:
        op.drop_column("auth_login_transactions", "flow_ciphertext")
        op.add_column("auth_login_transactions", sa.Column("nonce_digest", sa.String(length=64), nullable=False))
        op.add_column("auth_login_transactions", sa.Column("pkce_verifier_ciphertext", sa.String(length=1024), nullable=False))