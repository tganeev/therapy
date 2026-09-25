"""Аккаунты: врач (кабинет) и пациент (Android-контур)."""

import uuid
from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import Date, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.program import Program
    from app.models.session import Session


class User(Base):
    """Аккаунт пользователя: роль `doctor` или `patient`."""

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(16))  # "doctor" | "patient"
    birth_year: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.now)

    # Актуальная программа (одна; null — не назначена)
    program_id: Mapped[str | None] = mapped_column(ForeignKey("programs.id"))
    program_assigned_at: Mapped[date | None] = mapped_column(Date)

    program: Mapped["Program | None"] = relationship()
    sessions: Mapped[list["Session"]] = relationship(back_populates="patient")
