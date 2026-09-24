"""Тесты /health."""

from sqlalchemy import create_engine

from app.db import session as db_session


def test_health_ok(client) -> None:
    """БД доступна -> 200 и database=ok."""
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"


def test_health_db_down(client, monkeypatch) -> None:
    """БД недоступна -> 503 и database=error."""
    bad_engine = create_engine("postgresql+psycopg://lfk:lfk@127.0.0.1:59999/lfk")
    monkeypatch.setattr(db_session, "engine", bad_engine)
    response = client.get("/health")
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["database"] == "error"
