"""Схемы кабинета врача: пациент, программа и агрегаты дашборда.

Форма ответов — контракт `docs/web-api-contract.md` (разделы «Список
пациентов» и «Пациент»); типы фронтенда — `web/src/api/types.ts`.
"""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.session import SessionOut


class ProgramExerciseOut(BaseModel):
    """Упражнение программы: частота сессий и целевые повторы."""

    exercise_id: str
    sessions_per_week: int
    target_reps: int


class TrainingProgramOut(BaseModel):
    """Назначенная пациенту программа."""

    id: str
    title: str
    assigned_at: date
    period_weeks: int
    exercises: list[ProgramExerciseOut]
    installed_at: datetime | None = None


class PatientOut(BaseModel):
    """Пациент в кабинете врача."""

    id: uuid.UUID
    full_name: str
    login: str
    # Новые пациенты создаются только по логину/паролю — год неизвестен.
    birth_year: int | None
    program: TrainingProgramOut | None


class PatientTotals(BaseModel):
    """Итоги по всей истории пациента."""

    sessions: int
    total_reps: int
    correct_reps: int
    correct_ratio: float | None
    avg_tracked_ratio: float | None


ProgramStatus = Literal["Назначена", "Установлена", "В процессе", "Выполнена"]


class PatientOverviewOut(BaseModel):
    """Строка списка пациентов: агрегаты + последняя сессия."""

    patient: PatientOut
    last_session: SessionOut | None
    totals: PatientTotals
    program_completion: float | None
    today_completed: int = 0
    today_total: int = 0
    program_status: ProgramStatus | None = None
    strike: int = 0
    miss: int = 0


class PatientDetailOut(BaseModel):
    """Карточка пациента: программа и вся история сессий."""

    patient: PatientOut
    sessions: list[SessionOut]
