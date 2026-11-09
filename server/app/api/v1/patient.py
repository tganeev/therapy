"""Пациентский контур: свои данные, программа и история сессий.

Пока только чтение: сохранение сессий и привязка к токену — следующий шаг.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session as DbSession

from app.api.deps import require_patient
from app.db.session import get_db
from app.models.session import Session as SessionModel
from app.models.user import User
from app.schemas.patient_app import PatientCabinetOverview
from app.schemas.session import SessionOut
from app.services import planning as planning_service
from app.services.cabinet import patient_out

router = APIRouter(prefix="/patient", tags=["patient"])


@router.get("/overview", response_model=PatientCabinetOverview)
def overview(
    patient: User = Depends(require_patient),
    db: DbSession = Depends(get_db),
) -> PatientCabinetOverview:
    """Данные пациента для экрана тренировок.

    `program` — текущее назначение с плановыми занятиями; `sessions` — факт
    по убыванию даты. Клиент собирает `WorkoutView` существующей функцией
    `buildWorkouts`, чтобы не дублировать математику плана/факта.
    """
    assignment = planning_service.active_assignment(db, patient.id)
    sessions = (
        db.query(SessionModel)
        .filter_by(patient_id=patient.id)
        .order_by(SessionModel.started_at.desc())
        .all()
    )
    return PatientCabinetOverview(
        patient=patient_out(patient, assignment),
        program=planning_service.program_detail(db, patient.id),
        sessions=[SessionOut.model_validate(row) for row in sessions],
    )
