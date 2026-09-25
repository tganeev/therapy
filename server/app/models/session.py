"""Сессии тренировок: агрегаты движка (видео не передаётся и не хранится)."""

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.user import User


class Session(Base):
    """Сессия тренировки: сводка, повторы, события техники.

    `id` генерирует клиент (UUID) — повторная загрузка идемпотентна.
    """

    __tablename__ = "sessions"
    __table_args__ = (Index("ix_sessions_patient_started", "patient_id", "started_at"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    exercise_id: Mapped[str] = mapped_column(String(64), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime)
    device: Mapped[str] = mapped_column(String(16))  # "android" | "web"

    # Формат session_summary (docs/algo-spec.md §8)
    summary: Mapped[dict] = mapped_column(JSONB, default=dict)
    reps: Mapped[list] = mapped_column(JSONB, default=list)
    technique_events: Mapped[list] = mapped_column(JSONB, default=list)

    patient: Mapped["User"] = relationship(back_populates="sessions")
