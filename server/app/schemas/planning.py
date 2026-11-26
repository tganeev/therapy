"""Схемы планирования: назначение программы, шаблоны и план по датам.

Форма ответов — контракт `docs/web-api-contract.md` (разделы «Создание
пациента», «Назначение программы»). Типы фронтенда — `web/src/api/types.ts`.
"""

import uuid
from datetime import date, time
from typing import Literal

from pydantic import BaseModel, Field

# Допустимые границы: защита от опечаток в UI, не медицинские ограничения.
MAX_SETS = 10
MAX_REPS_PER_SET = 50
MAX_PERIOD_WEEKS = 52


class SessionTemplateExerciseIn(BaseModel):
    """Упражнение в шаблоне занятия (вход)."""

    exercise_id: str = Field(min_length=1, max_length=64)
    sets: int = Field(ge=1, le=MAX_SETS)
    reps_per_set: int = Field(ge=1, le=MAX_REPS_PER_SET)
    order_in_session: int = Field(ge=1)


class SessionTemplateIn(BaseModel):
    """Шаблон занятия (вход): упражнения, дни недели, время, номер."""

    seq_no: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=100)
    time_of_day: time
    days_of_week: list[int] = Field(min_length=1, max_length=7)
    exercises: list[SessionTemplateExerciseIn] = Field(min_length=1)


class PlannedSessionExerciseIn(BaseModel):
    """Упражнение в запланированном занятии (вход, при ручной правке)."""

    exercise_id: str = Field(min_length=1, max_length=64)
    sets: int = Field(ge=1, le=MAX_SETS)
    reps_per_set: int = Field(ge=1, le=MAX_REPS_PER_SET)
    order_in_session: int = Field(ge=1)


class PlannedSessionIn(BaseModel):
    """Запланированное занятие (вход, при ручной правке сгенерированного плана)."""

    date: date
    order_in_day: int = Field(ge=1, default=1)
    time_of_day: time
    seq_no: int = Field(ge=1)
    note: str | None = None
    exercises: list[PlannedSessionExerciseIn] = Field(min_length=1)


class ProgramAssignIn(BaseModel):
    """Назначение программы: заголовок, период, шаблоны и (опционально) план.

    Если `planned_sessions` не задан — сервер генерирует план из шаблонов.
    Если задан — используется как есть (врач отредактировал вручную).
    """

    title: str = Field(min_length=1, max_length=255)
    period_weeks: int = Field(ge=1, le=MAX_PERIOD_WEEKS)
    starts_on: date
    templates: list[SessionTemplateIn] = Field(min_length=1)
    planned_sessions: list[PlannedSessionIn] | None = None
    future_action: str | None = Field(
        default="replace",
        description="При переназначении: replace | keep_until_period_end | cancel",
    )


# ---------------- ответы ----------------


class SessionTemplateExerciseOut(BaseModel):
    """Упражнение в шаблоне (ответ)."""

    exercise_id: str
    sets: int
    reps_per_set: int
    order_in_session: int


class SessionTemplateOut(BaseModel):
    """Шаблон занятия (ответ)."""

    id: uuid.UUID
    seq_no: int
    title: str
    time_of_day: time
    days_of_week: list[int]
    exercises: list[SessionTemplateExerciseOut]


class PlannedSessionExerciseOut(BaseModel):
    """Упражнение в запланированном занятии (ответ)."""

    exercise_id: str
    sets: int
    reps_per_set: int
    order_in_session: int


class PlannedSessionOut(BaseModel):
    """Запланированное занятие (ответ)."""

    id: uuid.UUID
    date: date
    order_in_day: int
    time_of_day: time
    seq_no: int
    note: str | None
    exercises: list[PlannedSessionExerciseOut]


class ProgramAssignmentOut(BaseModel):
    """Версия назначения без вложенных шаблонов и сессий."""

    id: uuid.UUID
    title: str
    period_weeks: int
    starts_on: date
    ended_at: date | None
    created_at: date | None = None


class ProgramDetailOut(BaseModel):
    """Текущее назначение с шаблонами, планом и историей версий."""

    assignment: ProgramAssignmentOut
    templates: list[SessionTemplateOut]
    planned_sessions: list[PlannedSessionOut]
    history: list[ProgramAssignmentOut]


class PatientCreateIn(BaseModel):
    """Создание пациента врачом: осмысленный логин; пароль может быть пустым.

    Если пароль не передан, сервер сгенерирует его (как в пилотной форме).
    """

    login: str = Field(min_length=6, max_length=24, pattern=r"^[a-z][a-z]+$")
    password: str | None = Field(default=None, min_length=1, max_length=255)


class LoginSuggestionOut(BaseModel):
    """Свободный осмысленный логин (например, `kindstep`)."""

    login: str


class PatientCreatedOut(BaseModel):
    """Ответ на создание пациента.

    `initial_password` — введённый врачом или сгенерированный пароль,
    возвращается один раз для передачи пациенту; повторно получить нельзя.
    """

    id: uuid.UUID
    login: str
    role: Literal["patient"] = "patient"
    initial_password: str
