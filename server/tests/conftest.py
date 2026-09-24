"""Общие фикстуры тестов.

Тесты требуют запущенную PostgreSQL (по умолчанию — из docker-compose:
`docker compose up -d db`).
"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> Iterator[TestClient]:
    """HTTP-клиент приложения без реального сетевого связывания."""
    with TestClient(app) as test_client:
        yield test_client
