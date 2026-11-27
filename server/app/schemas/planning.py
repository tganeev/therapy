"""Схемы планирования: назначение программы, шаблоны и план по датам.

Форма ответов — контракт `docs/web-api-contract.md` (разделы «Создание
пациента», «Назначение программы»). Типы фронтенда — `web/src/api/types.ts`.
"""

import uuid
from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.rehab_program import EXERCISE_IDS, SLOTS, default_settings, thresholds_for

RehabSlot = Literal["morning", "day", "evening"]

# Допустимые границы: защита от опечаток в UI, не медицинские ограничения.
MAX_SETS = 20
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


class ExerciseThresholdsIn(BaseModel):
    gesture_stable_ms: int = Field(ge=50, le=2000)
    extension_ratio: float = Field(ge=0.1, le=10)
    fan_open_ratio: float = Field(ge=0.1, le=10)
    fan_close_ratio: float = Field(ge=0.1, le=10)
    claw_fist_ratio: float = Field(ge=0.1, le=10)
    claw_straight_ratio: float = Field(ge=0.1, le=10)
    thumb_touch_distance: float = Field(ge=0, le=1)
    piano_touch_distance: float = Field(ge=0, le=1)
    wall_stable_frames: int = Field(ge=1, le=30)
    wall_lift_delta: float = Field(ge=0, le=1)
    wall_thumb_delta: float = Field(ge=0, le=1)
    wall_release_delta: float = Field(ge=0, le=1)
    wall_thumb_release_delta: float = Field(ge=0, le=1)
    wall_down_delta: float = Field(ge=0, le=1)


class RehabExerciseSettingsIn(BaseModel):
    exercise_id: str = Field(pattern=r"^ex[1-7]$")
    name: str = Field(min_length=1, max_length=100)
    sets: int = Field(ge=1, le=20)
    reps: int = Field(ge=1, le=50)
    rest_seconds: int = Field(ge=0, le=300)
    difficulty: Literal["EASY", "MEDIUM", "HARD"]
    use_custom_thresholds: bool = False
    custom_thresholds: ExerciseThresholdsIn = Field(
        default_factory=lambda: ExerciseThresholdsIn.model_validate(thresholds_for("MEDIUM"))
    )


class RehabComplexSettingsIn(BaseModel):
    """Один комплекс: утренний, дневной или вечерний."""

    enabled: bool = True
    exercises: list[RehabExerciseSettingsIn] = Field(
        default_factory=lambda: [
            RehabExerciseSettingsIn.model_validate(item) for item in default_settings()["exercises"]
        ]
    )

    @field_validator("exercises")
    @classmethod
    def check_exercises(cls, value: list[RehabExerciseSettingsIn]) -> list[RehabExerciseSettingsIn]:
        expected = set(EXERCISE_IDS)
        ids = [item.exercise_id for item in value]
        if len(ids) != len(set(ids)) or not set(ids).issubset(expected):
            raise ValueError(f"exercises: ожидались {', '.join(EXERCISE_IDS)} без повторов")
        return value


class RehabProgramSettingsIn(BaseModel):
    duration_days: int = Field(default=120, ge=1, le=365)
    complexes: dict[RehabSlot, RehabComplexSettingsIn] = Field(
        default_factory=lambda: {
            key: RehabComplexSettingsIn.model_validate(value)
            for key, value in default_settings()["complexes"].items()
        }
    )
    exercises: list[RehabExerciseSettingsIn] | None = None

    @model_validator(mode="before")
    @classmethod
    def legacy_exercises(cls, data):
        if isinstance(data, BaseModel):
            data = data.model_dump()
        if not isinstance(data, dict) or "complexes" in data:
            return data
        exercises = data.get("exercises")
        if not isinstance(exercises, list):
            return data
        defaults = {item["exercise_id"]: item for item in default_settings()["exercises"]}
        normalized = []
        for item in exercises:
            if isinstance(item, BaseModel):
                item = item.model_dump()
            if not isinstance(item, dict):
                normalized.append(item)
                continue
            normalized.append({**defaults.get(item.get("exercise_id"), {}), **item})
        return {
            **data,
            "exercises": normalized,
            "complexes": {slot: {"enabled": True, "exercises": normalized} for slot, _, _ in SLOTS},
        }

    @field_validator("complexes")
    @classmethod
    def check_complexes(cls, value: dict[RehabSlot, RehabComplexSettingsIn]):
        if set(value) != {"morning", "day", "evening"}:
            raise ValueError("complexes: нужны morning, day и evening")
        enabled = [
            complex_settings for complex_settings in value.values() if complex_settings.enabled
        ]
        if not enabled:
            raise ValueError("complexes: нужно включить хотя бы один комплекс")
        if any(not complex_settings.exercises for complex_settings in enabled):
            raise ValueError("complexes: в каждом включённом комплексе должно быть упражнение")
        return value


class PilotAssignProgramIn(BaseModel):
    start_date: date
    settings: RehabProgramSettingsIn = Field(
        default_factory=lambda: RehabProgramSettingsIn.model_validate(default_settings())
    )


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
    settings: RehabProgramSettingsIn | None = None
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
    installed_at: datetime | None = None
    settings: RehabProgramSettingsIn | None = None


class ProgramDetailOut(BaseModel):
    """Текущее назначение с шаблонами, планом и историей версий."""

    assignment: ProgramAssignmentOut
    templates: list[SessionTemplateOut]
    planned_sessions: list[PlannedSessionOut]
    history: list[ProgramAssignmentOut]


class PilotSessionOut(BaseModel):
    id: str
    date: date
    slot: RehabSlot
    status: Literal["COMPLETED", "PENDING"]
    duration_seconds: int | None = None
    systolic: int | None = None
    diastolic: int | None = None
    pulse: int | None = None
    reps_done: int | None = None
    reps_plan: int | None = None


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
