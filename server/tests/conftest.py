"""Общие фикстуры тестов.

Интеграционные тесты работают с отдельной БД `lfk_test` в той же
PostgreSQL, что указана в DATABASE_URL (создаётся на лету). Нужен
запущенный PostgreSQL: `docker compose up -d db`.
"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, make_url, text
from sqlalchemy.orm import Session as DbSession

from app.core.config import get_settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app

TEST_DB_NAME = "lfk_test"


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
