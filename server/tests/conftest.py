"""Общие фикстуры тестов.

Интеграционные тесты работают с отдельной БД `lfk_test` в той же
PostgreSQL, что указана в DATABASE_URL (создаётся на лету). Нужен
запущенный PostgreSQL: `docker compose up -d db`.
"""

import sys
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, make_url, text
from sqlalchemy.orm import Session as DbSession

from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.user import User

TEST_DB_NAME = "lfk_test"

# ML-контур (tools/) — источник демо-данных для тестов кабинета (`build_demo`).
TOOLS_DIR = Path(__file__).resolve().parents[2] / "tools"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

DOCTOR_PASSWORD = "doctor-pass"
PATIENT_PASSWORD = "patient-pass"


def _test_database_url() -> str:
    """URL тестовой БД; при отсутствии — создаёт её через служебную БД."""
    base_url = make_url(get_settings().database_url)
    if base_url.database == TEST_DB_NAME:
        return base_url.render_as_string(hide_password=False)

    maintenance = create_engine(base_url.set(database="postgres"))
    try:
        with maintenance.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
            exists = conn.execute(
                text("SELECT 1 FROM pg_database WHERE datname = :name"),
                {"name": TEST_DB_NAME},
            ).first()
            if exists is None:
                conn.execute(text(f'CREATE DATABASE "{TEST_DB_NAME}"'))
    finally:
        maintenance.dispose()
    return base_url.set(database=TEST_DB_NAME).render_as_string(hide_password=False)


@pytest.fixture(scope="session")
def test_database_url() -> str:
    return _test_database_url()


@pytest.fixture()
def db(test_database_url: str) -> Iterator[DbSession]:
    """Чистая схема на каждый тест: create_all до, drop_all после."""
    engine = create_engine(test_database_url)
    Base.metadata.create_all(engine)
    try:
        with DbSession(engine) as session:
            yield session
    finally:
        Base.metadata.drop_all(engine)
        engine.dispose()


@pytest.fixture()
def client(db: DbSession) -> Iterator[TestClient]:
    """HTTP-клиент приложения; get_db отдаёт тестовую сессию."""

    def override_get_db() -> Iterator[DbSession]:
        yield db

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def _bearer(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(str(user.id), user.role)}"}


@pytest.fixture()
def doctor(db: DbSession) -> User:
    """Врач кабинета с bcrypt-паролем `DOCTOR_PASSWORD`."""
    user = User(
        email="doctor@test.local",
        password_hash=hash_password(DOCTOR_PASSWORD),
        full_name="Смирнова Ольга Ивановна",
        role="doctor",
    )
    db.add(user)
    db.commit()
    return user


@pytest.fixture()
def doctor_credentials(doctor: User) -> dict[str, str]:
    return {"email": doctor.email, "password": DOCTOR_PASSWORD}


@pytest.fixture()
def doctor_headers(doctor: User) -> dict[str, str]:
    return _bearer(doctor)


@pytest.fixture()
def patient_user(db: DbSession) -> User:
    """Пациент Android-контура (для проверок ролей)."""
    user = User(
        email="patient@test.local",
        password_hash=hash_password(PATIENT_PASSWORD),
        full_name="Иванова Анна Сергеевна",
        role="patient",
        birth_year=1992,
    )
    db.add(user)
    db.commit()
    return user


@pytest.fixture()
def patient_credentials(patient_user: User) -> dict[str, str]:
    return {"email": patient_user.email, "password": PATIENT_PASSWORD}


@pytest.fixture()
def patient_headers(patient_user: User) -> dict[str, str]:
    return _bearer(patient_user)
