"""Ответы пациентского контура: свои данные, программа и сессии.

Отдельный модуль, чтобы не смешивать врачебные схемы (`PatientOverviewOut` —
строка списка пациентов) с пациентским bootstrap-ответом.
"""

from pydantic import BaseModel

from app.schemas.patient import PatientOut
from app.schemas.planning import ProgramDetailOut
from app.schemas.session import SessionOut


class PatientCabinetOverview(BaseModel):
    """Всё, что нужно пациенту для экрана тренировок."""

    patient: PatientOut
    program: ProgramDetailOut | None
    sessions: list[SessionOut]
