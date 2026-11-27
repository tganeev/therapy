"""Схемы сессий.

Формат сводки повторяет `session_summary` эталонного движка
(docs/algo-spec.md §8), имена полей — snake_case REST-стиля
(docs/web-api-contract.md).
"""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class RepEvent(BaseModel):
    """Повтор: границы по времени, корректность и метрики на пике."""

    rep: int
    t_start_ms: int
    t_end_ms: int
    correct: bool
    metrics: dict[str, float]
    errors: list[str] = Field(default_factory=list)


class TechniqueEvent(BaseModel):
    """Событие техники (нарушение правила упражнения)."""

    rule: str
    prompt_key: str
    severity: Literal["warning"] = "warning"
    t_ms: int


RehabSlot = Literal["morning", "day", "evening"]


class SessionSummary(BaseModel):
    """Сводка сессии — формат `session_summary` (docs/algo-spec.md §8)."""

    exercise_id: str
    total_reps: int
    correct_reps: int
    correct_ratio: float | None
    rom: dict[str, list[float]]
    technique_counts: dict[str, int]
    tracking_lost_count: int
    tracked_ratio: float | None
    duration_ms: int
    summary_state: Literal["completed", "interrupted"]
    slot: RehabSlot | None = None
    systolic: int | None = Field(default=None, ge=50, le=300)
    diastolic: int | None = Field(default=None, ge=30, le=200)
    pulse: int | None = Field(default=None, ge=20, le=250)


class ClientSessionCreate(BaseModel):
    """Тело загрузки сессии; `patient_id` добавляет публичный контракт."""

    id: str
    exercise_id: str
    started_at: datetime
    device: Literal["android", "web"]
    summary: SessionSummary
    reps: list[RepEvent] = Field(default_factory=list)
    technique_events: list[TechniqueEvent] = Field(default_factory=list)


class SessionCreate(ClientSessionCreate):
    """Загрузка сессии клиентом (Android/веб).

    `id` генерирует клиент: повторный POST с тем же id идемпотентен.
    """

    patient_id: uuid.UUID


class SessionOut(BaseModel):
    """Сессия в списках (без повторов и событий техники)."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    patient_id: uuid.UUID
    exercise_id: str
    started_at: datetime
    device: str
    summary: SessionSummary


class SessionDetailOut(SessionOut):
    """Сессия в детальной выдаче."""

    reps: list[RepEvent]
    technique_events: list[TechniqueEvent]
