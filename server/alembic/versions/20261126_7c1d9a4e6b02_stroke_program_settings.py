"""stroke rehab program settings

Revision ID: 7c1d9a4e6b02
Revises: 3f9b21c8a4d7
Create Date: 2026-11-26
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "7c1d9a4e6b02"
down_revision: Union[str, None] = "3f9b21c8a4d7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "program_assignments",
        sa.Column("settings", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("program_assignments", "settings")
