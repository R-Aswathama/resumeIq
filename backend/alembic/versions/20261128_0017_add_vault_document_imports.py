"""Track documents imported into each Career Vault."""
from alembic import op
import sqlalchemy as sa

revision = "20261128_0017"
down_revision = "20261124_0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "vault_document_imports",
        sa.Column("vault_id", sa.String(32), sa.ForeignKey("career_vaults.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("document_hash", sa.String(64), primary_key=True),
    )


def downgrade() -> None:
    op.drop_table("vault_document_imports")
