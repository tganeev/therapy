"""Кабинет врача: список пациентов и карточка пациента.

Доступ — только роль `doctor` (`app.api.deps.require_doctor`).
"""

import uuid
from collections import defaultdict
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DbSession

from app.api.deps import require_doctor
from app.db.session import get_db
from app.models.session import Session as SessionModel
from app.models.user import User
from app.schemas.patient import PatientDetailOut, PatientOverviewOut
from app.schemas.session import SessionOut
from app.services.cabinet import patient_out, patient_overview

router = APIRouter(prefix="/doctor", tags=["doctor"], dependencies=[Depends(require_doctor)])


def _patient_not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Пациент не найден")


def _last_session_key(overview: PatientOverviewOut) -> datetime:
    """Ключ сортировки: пациенты без сессий — в конце списка."""
    if overview.last_session is None:
        return datetime.min
    return overview.last_session.started_at


@router.get("/patients", response_model=list[PatientOverviewOut])
def list_patients(db: DbSession = Depends(get_db)) -> list[PatientOverviewOut]:
    """Пациенты с агрегатами; порядок — по дате последней сессии (убывание)."""
    patients = db.query(User).filter(User.role == "patient").order_by(User.full_name).all()
    if not patients:
        return []

    sessions_by_patient: dict[uuid.UUID, list[SessionModel]] = defaultdict(list)
    rows = (
        db.query(SessionModel)
        .filter(SessionModel.patient_id.in_([patient.id for patient in patients]))
        .all()
    )
    for row in rows:
        sessions_by_patient[row.patient_id].append(row)

    overviews = [patient_overview(patient, sessions_by_patient[patient.id]) for patient in patients]
    overviews.sort(key=_last_session_key, reverse=True)
    return overviews


@router.get("/patients/{patient_id}", response_model=PatientDetailOut)
def get_patient(patient_id: str, db: DbSession = Depends(get_db)) -> PatientDetailOut:
    """Карточка пациента: программа и сессии по убыванию даты (404 — не найден)."""
    try:
        key = uuid.UUID(patient_id)
    except ValueError:
        raise _patient_not_found() from None

    patient = db.get(User, key)
    if patient is None or patient.role != "patient":
        raise _patient_not_found()

    sessions = (
        db.query(SessionModel)
        .filter(SessionModel.patient_id == patient.id)
        .order_by(SessionModel.started_at.desc())
        .all()
    )
    return PatientDetailOut(
        patient=patient_out(patient),
        sessions=[SessionOut.model_validate(session) for session in sessions],
    )
