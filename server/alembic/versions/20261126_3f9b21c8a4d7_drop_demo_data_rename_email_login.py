"""drop demo data: users.email -> users.login

Удаляет все существующие данные (перенос не требуется) и переименовывает
колонку учётки. Downgrade восстанавливает только схему, данные не возвращает.

Revision ID: 3f9b21c8a4d7
Revises: e1b9a7c67ccd
Create Date: 2026-11-26
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "3f9b21c8a4d7"
down_revision: Union[str, None] = "e1b9a7c67ccd"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "TRUNCATE TABLE planned_session_exercises, session_template_exercises, "
        "planned_sessions, session_templates, program_assignments, sessions, "
        "users, program_exercises, programs RESTART IDENTITY CASCADE"
    )
    op.drop_index(op.f("ix_users_email"), table_name="users")
    op.alter_column(
        "users",
        "email",
        new_column_name="login",
        existing_type=sa.String(length=255),
        nullable=False,
    )
    op.create_index(op.f("ix_users_login"), "users", ["login"], unique=True)


def downgrade() -> None:
    op.drop_index(op.f("ix_users_login"), table_name="users")
    op.alter_column(
        "users",
        "login",
        new_column_name="email",
        existing_type=sa.String(length=255),
        nullable=False,
    )
    op.create_index(op.f("ix_users_email"), "users", ["email"], unique=True)
