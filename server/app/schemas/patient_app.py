"""Ответы пациентского контура: свои данные, программа и сессии.

Отдельный модуль, чтобы не смешивать врачебные схемы (`PatientOverviewOut` —
строка списка пациентов) с пациентским bootstrap-ответом.
"""

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.schemas.patient import PatientOut
from app.schemas.planning import ProgramDetailOut
from app.schemas.session import SessionOut


class PatientCabinetOverview(BaseModel):
    """Всё, что нужно пациенту для экрана тренировок."""

    patient: PatientOut
    program: ProgramDetailOut | None
    sessions: list[SessionOut]
    only_current_date: bool = True


class ProgramInstallIn(BaseModel):
    """Отметка об установке назначенной программы на устройстве."""

    assignment_id: uuid.UUID | None = None


class ProgramInstallOut(BaseModel):
    """Подтверждение отметки установки."""

    assignment_id: uuid.UUID
    installed_at: datetime


class PasswordChangeIn(BaseModel):
    """Смена пароля пациентом из личного кабинета."""

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)
