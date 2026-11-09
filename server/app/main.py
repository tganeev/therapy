"""Точка входа FastAPI-приложения.

Запуск:
    uvicorn app.main:app --reload
"""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import auth, doctor, health, patient, sessions
from app.core.config import get_settings

settings = get_settings()
logging.basicConfig(level=settings.log_level.upper())


def create_app() -> FastAPI:
    """Фабрика приложения (используется в тестах и при запуске)."""
    app = FastAPI(
        title="Виртуальный инструктор ЛФК — API",
        version="0.1.0",
        description=(
            "Исследовательский MVP. Принимает метрики тренировок "
            "(повторы, углы, события техники) от Android/веб-клиентов и "
            "служит кабинетом врача. Исходное видео не передаётся и не "
            "хранится."
        ),
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health.router)
    app.include_router(auth.router, prefix="/api/v1")
    app.include_router(doctor.router, prefix="/api/v1")
    app.include_router(patient.router, prefix="/api/v1")
    app.include_router(sessions.router, prefix="/api/v1")
    return app


app = create_app()
