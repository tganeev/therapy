"""program install marker and demo patient removal

Revision ID: 1a2b3c4d5e6f
Revises: 7c1d9a4e6b02
Create Date: 2026-11-27
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "1a2b3c4d5e6f"
down_revision: Union[str, None] = "7c1d9a4e6b02"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "program_assignments",
        sa.Column("installed_at", sa.DateTime(), nullable=True),
    )
    op.execute(
        "DELETE FROM planned_session_exercises WHERE planned_session_id IN ("
        "SELECT id FROM planned_sessions WHERE patient_id IN ("
        "SELECT id FROM users WHERE login = 'user'"
        "))"
    )
    op.execute(
        "DELETE FROM sessions WHERE patient_id IN ("
        "SELECT id FROM users WHERE login = 'user'"
        ")"
    )
    op.execute(
        "DELETE FROM program_assignments WHERE patient_id IN ("
        "SELECT id FROM users WHERE login = 'user'"
        ")"
    )
    op.execute(
        "DELETE FROM planned_sessions WHERE patient_id IN ("
        "SELECT id FROM users WHERE login = 'user'"
        ")"
    )
    op.execute("DELETE FROM users WHERE login = 'user'")


def downgrade() -> None:
    op.drop_column("program_assignments", "installed_at")
