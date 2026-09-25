"""Программы реабилитации: шаблон и упражнения внутри."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Program(Base):
    """Программа: период в неделях и состав упражнений."""

    __tablename__ = "programs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    title: Mapped[str] = mapped_column(String(255))
    period_weeks: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    exercises: Mapped[list["ProgramExercise"]] = relationship(
        back_populates="program",
        cascade="all, delete-orphan",
        order_by="ProgramExercise.exercise_id",
    )


class ProgramExercise(Base):
    """Упражнение в программе: частота сессий и целевые повторы."""

    __tablename__ = "program_exercises"

    program_id: Mapped[str] = mapped_column(ForeignKey("programs.id"), primary_key=True)
    exercise_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    sessions_per_week: Mapped[int] = mapped_column(Integer)
    target_reps: Mapped[int] = mapped_column(Integer)

    program: Mapped[Program] = relationship(back_populates="exercises")
