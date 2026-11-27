"""Планирование реабилитации: назначения, шаблоны сессий и план по датам.

Модель из `current_realization.md` §2.1. Ключевые принципы:

- `ProgramAssignment` — версия назначения. Переназначение создаёт новую
  запись, старая закрывается `ended_at`; история сохраняется.
- `SessionTemplate` — шаблон занятия: набор упражнений, дни недели и время.
- `PlannedSession` — конкретное занятие с датой и временем. Генерируется из
  шаблона, но правится вручную; поэтому хранит собственные копии полей.
- `PlannedSessionExercise` — упражнение внутри занятия с подходами.

Факт (`Session`) по-прежнему хранит одно упражнение на запись и сопоставляется
с планом по `(patient_id, date, exercise_id)` — см. `current_realization.md` §2.4.
"""

import uuid
from datetime import date, datetime, time
from typing import TYPE_CHECKING

from sqlalchemy import (
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.user import User


class ProgramAssignment(Base):
    """Версия назначения программы пациенту.

    Активное назначение — то, у которого `ended_at IS NULL`.
    При переназначении старое закрывается датой `ended_at`, создаётся новое.
    """

    __tablename__ = "program_assignments"
    __table_args__ = (Index("ix_program_assignments_patient_starts", "patient_id", "starts_on"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(255))
    period_weeks: Mapped[int] = mapped_column(Integer)
    starts_on: Mapped[date] = mapped_column(Date)
    ended_at: Mapped[date | None] = mapped_column(Date)
    created_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)
    installed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)
    settings: Mapped[dict | None] = mapped_column(JSONB, nullable=True, default=None)

    patient: Mapped["User"] = relationship(foreign_keys=[patient_id])
    created_by: Mapped["User | None"] = relationship(foreign_keys=[created_by_id])
    templates: Mapped[list["SessionTemplate"]] = relationship(
        back_populates="assignment",
        cascade="all, delete-orphan",
        order_by="SessionTemplate.seq_no",
    )
    planned_sessions: Mapped[list["PlannedSession"]] = relationship(
        back_populates="assignment",
        cascade="all, delete-orphan",
        order_by="PlannedSession.date, PlannedSession.order_in_day",
    )


class SessionTemplate(Base):
    """Шаблон занятия: набор упражнений, дни недели и время.

    `seq_no` — сквозной номер сессии от старта лечения (не сбрасывается при
    переназначении). `days_of_week` — массив 1..7 (пн=1).
    """

    __tablename__ = "session_templates"
    __table_args__ = (
        UniqueConstraint("assignment_id", "seq_no", name="uq_session_templates_assignment_seq"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    assignment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("program_assignments.id", ondelete="CASCADE")
    )
    seq_no: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(100))
    time_of_day: Mapped[time] = mapped_column(Time)
    days_of_week: Mapped[list[int]] = mapped_column(JSONB, default=list)

    assignment: Mapped[ProgramAssignment] = relationship(back_populates="templates")
    exercises: Mapped[list["SessionTemplateExercise"]] = relationship(
        back_populates="template",
        cascade="all, delete-orphan",
        order_by="SessionTemplateExercise.order_in_session",
    )


class SessionTemplateExercise(Base):
    """Упражнение в шаблоне занятия."""

    __tablename__ = "session_template_exercises"
    __table_args__ = (
        UniqueConstraint(
            "template_id",
            "exercise_id",
            "order_in_session",
            name="uq_session_template_exercises_order",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    template_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("session_templates.id", ondelete="CASCADE")
    )
    exercise_id: Mapped[str] = mapped_column(String(64))
    sets: Mapped[int] = mapped_column(Integer)
    reps_per_set: Mapped[int] = mapped_column(Integer)
    order_in_session: Mapped[int] = mapped_column(Integer)

    template: Mapped[SessionTemplate] = relationship(back_populates="exercises")


class PlannedSession(Base):
    """Запланированное занятие с конкретной датой.

    Хранит собственные `time_of_day` и `seq_no`, скопированные из шаблона:
    после генерации врач может править даты и время, и план не «съезжает»
    при последующей правке шаблона.
    """

    __tablename__ = "planned_sessions"
    __table_args__ = (
        Index("ix_planned_sessions_patient_date", "patient_id", "date"),
        UniqueConstraint(
            "patient_id",
            "date",
            "order_in_day",
            name="uq_planned_sessions_patient_date_order",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    assignment_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("program_assignments.id", ondelete="CASCADE")
    )
    template_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("session_templates.id", ondelete="SET NULL")
    )
    patient_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    date: Mapped[date] = mapped_column(Date)
    order_in_day: Mapped[int] = mapped_column(Integer, default=1)
    time_of_day: Mapped[time] = mapped_column(Time)
    seq_no: Mapped[int] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(Text)

    assignment: Mapped[ProgramAssignment] = relationship(back_populates="planned_sessions")
    template: Mapped[SessionTemplate | None] = relationship()
    exercises: Mapped[list["PlannedSessionExercise"]] = relationship(
        back_populates="planned_session",
        cascade="all, delete-orphan",
        order_by="PlannedSessionExercise.order_in_session",
    )


class PlannedSessionExercise(Base):
    """Упражнение внутри запланированного занятия."""

    __tablename__ = "planned_session_exercises"
    __table_args__ = (
        UniqueConstraint(
            "planned_session_id",
            "exercise_id",
            "order_in_session",
            name="uq_planned_session_exercises_order",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    planned_session_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("planned_sessions.id", ondelete="CASCADE")
    )
    exercise_id: Mapped[str] = mapped_column(String(64))
    sets: Mapped[int] = mapped_column(Integer)
    reps_per_set: Mapped[int] = mapped_column(Integer)
    order_in_session: Mapped[int] = mapped_column(Integer)

    planned_session: Mapped[PlannedSession] = relationship(back_populates="exercises")
