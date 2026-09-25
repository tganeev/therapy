#!/usr/bin/env python3
"""Демо-данные в БД: врач, пациенты с программами и сессиями.

Источник — `build_demo()` из tools/gen_demo_data.py (прогон golden-фикстур
эталонным движком): тот же детерминированный набор, что видит фронтенд в
демо-режиме (`web/src/data/demo.json`), но с «якорем» на сегодня и записанный
в PostgreSQL.

Запуск (из server/, БД с применёнными миграциями):
    ./venv/bin/python scripts/seed_demo.py
Повторный запуск идемпотентен (upsert по ключам). Функция `seed(db)` работает
с любой сессией SQLAlchemy (её использует и pytest-фикстура в tests/).
"""

from __future__ import annotations

import sys
import uuid
from datetime import date, datetime
from pathlib import Path

from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session as DbSession

REPO = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(REPO / "tools"))
sys.path.insert(0, str(REPO / "server"))

from gen_demo_data import DOCTOR, build_demo  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.models.program import Program, ProgramExercise  # noqa: E402
from app.models.session import Session  # noqa: E402
from app.models.user import User  # noqa: E402

DEMO_PASSWORD = "demo123"


def upsert_doctor(db, password_hash: str) -> User:
    user = db.query(User).filter_by(email=DOCTOR["email"]).one_or_none()
    if user is None:
        user = User(email=DOCTOR["email"], role="doctor")
        db.add(user)
    user.full_name = DOCTOR["full_name"]
    user.password_hash = password_hash
    return user


def upsert_program(db, program: dict) -> Program:
    row = db.get(Program, program["id"])
    if row is None:
        row = Program(id=program["id"])
        db.add(row)
    row.title = program["title"]
    row.period_weeks = program["period_weeks"]
    db.flush()
    existing = {e.exercise_id: e for e in row.exercises}
    for item in program["exercises"]:
        exercise = existing.get(item["exercise_id"])
        if exercise is None:
            exercise = ProgramExercise(program_id=row.id, exercise_id=item["exercise_id"])
            db.add(exercise)
        exercise.sessions_per_week = item["sessions_per_week"]
        exercise.target_reps = item["target_reps"]
    return row


def upsert_patient(db, patient: dict, password_hash: str) -> User:
    email = f"{patient['id'].removeprefix('p-')}@demo.local"
    user = db.query(User).filter_by(email=email).one_or_none()
    if user is None:
        user = User(email=email, role="patient")
        db.add(user)
    user.full_name = patient["full_name"]
    user.birth_year = patient["birth_year"]
    user.password_hash = password_hash
    program = patient["program"]
    user.program_id = upsert_program(db, program).id
    user.program_assigned_at = date.fromisoformat(program["assigned_at"])
    return user


def upsert_session(db, session: dict, patient_ids: dict[str, uuid.UUID]) -> None:
    row = db.get(Session, session["id"])
    if row is None:
        row = Session(id=session["id"])
        db.add(row)
    row.patient_id = patient_ids[session["patient_id"]]
    row.exercise_id = session["exercise_id"]
    row.started_at = datetime.fromisoformat(session["started_at"])
    row.device = session["device"]
    row.summary = session["summary"]
    row.reps = session["reps"]
    row.technique_events = session["technique_events"]


def seed(db: DbSession) -> dict:
    """Наполняет БД демо-данными из `build_demo()`; возвращает сам датасет.

    Идемпотентно (upsert по ключам). Используется скриптом и тестами кабинета.
    """
    demo = build_demo()
    password_hash = hash_password(DEMO_PASSWORD)

    upsert_doctor(db, password_hash)
    patient_ids: dict[str, uuid.UUID] = {}
    for patient in demo["patients"]:
        patient_ids[patient["id"]] = upsert_patient(db, patient, password_hash).id
    db.flush()
    for session in demo["sessions"]:
        upsert_session(db, session, patient_ids)
    db.commit()
    return demo


def main() -> int:
    try:
        with SessionLocal() as db:
            demo = seed(db)
    except ProgrammingError:
        print("В БД нет таблиц — сначала примените миграции:")
        print("  ./venv/bin/alembic upgrade head")
        return 1

    print(f"Врач: {DOCTOR['email']} / {DEMO_PASSWORD}")
    print(
        f"Пациентов: {len(demo['patients'])}, сессий: {len(demo['sessions'])}, "
        f"якорная дата: {demo['anchor_date']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
