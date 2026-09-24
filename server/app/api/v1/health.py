"""Healthcheck: статус API и доступность базы данных."""

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.db import session as db_session

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> JSONResponse:
    """200, если API и БД живы; 503, если БД недоступна."""
    try:
        with db_session.engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001 — любой сбой соединения = БД недоступна
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "database": "error"},
        )
    return JSONResponse(status_code=200, content={"status": "ok", "database": "ok"})
