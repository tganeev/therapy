#!/usr/bin/env python3
"""Аккаунты в БД: врач `admin` и пациент `user`.

Запуск (из server/, БД с применёнными миграциями):
    ./venv/bin/python scripts/seed_demo.py
Повторный запуск идемпотентен (upsert по логину). Функция `seed(db)` работает
с любой сессией SQLAlchemy (её используют тесты).
"""

from __future__ import annotations

import sys
from pathlib import Path

from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session as DbSession

REPO = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(REPO / "server"))

from app.core.security import hash_password  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.models.user import User  # noqa: E402

ADMIN = {
    "login": "admin",
    "password": "admin",
    "role": "doctor",
    "full_name": "Администратор",
}
USER = {
    "login": "user",
    "password": "user",
    "role": "patient",
    "full_name": "Пользователь",
}


def upsert_account(db: DbSession, account: dict) -> User:
    """Создаёт или обновляет аккаунт по логину."""
    user = db.query(User).filter_by(login=account["login"]).one_or_none()
    if user is None:
        user = User(login=account["login"], role=account["role"])
        db.add(user)
    user.full_name = account["full_name"]
    user.password_hash = hash_password(account["password"])
    return user


def seed(db: DbSession) -> list[User]:
    """Создаёт/обновляет аккаунты `ADMIN` и `USER` (upsert по логину)."""
    users = [upsert_account(db, account) for account in (ADMIN, USER)]
    db.commit()
    return users


def main() -> int:
    try:
        with SessionLocal() as db:
            seed(db)
    except ProgrammingError:
        print("В БД нет таблиц — сначала примените миграции:")
        print("  ./venv/bin/alembic upgrade head")
        return 1

    for account in (ADMIN, USER):
        print(f"Аккаунт: {account['login']} / {account['password']} ({account['role']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
