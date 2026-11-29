"""Пациентский контур: свои данные, программа, история и загрузка сессий."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DbSession

from app.api.deps import require_patient
from app.core.security import hash_password, verify_password
from app.db.session import get_db
from app.models.session import Session as SessionModel
from app.models.user import User
from app.schemas.chat import ChatMessageCreateIn, ChatMessageOut
from app.schemas.patient_app import (
    PasswordChangeIn,
    PatientCabinetOverview,
    ProgramInstallIn,
    ProgramInstallOut,
)
from app.schemas.session import ClientSessionCreate, SessionDetailOut, SessionOut
from app.services import app_settings as app_settings_service
from app.services import chat as chat_service
from app.services import planning as planning_service
from app.services.cabinet import patient_out
from app.services.sessions import save_session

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
        only_current_date=app_settings_service.get_only_current_date(db),
    )


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    payload: PasswordChangeIn,
    patient: User = Depends(require_patient),
    db: DbSession = Depends(get_db),
) -> None:
    """Меняет пароль пациента после проверки текущего."""
    if not verify_password(payload.current_password, patient.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Неверный текущий пароль",
        )
    patient.password_hash = hash_password(payload.new_password)
    db.commit()


@router.post("/program/install", response_model=ProgramInstallOut)
def install_program(
    payload: ProgramInstallIn,
    patient: User = Depends(require_patient),
    db: DbSession = Depends(get_db),
) -> ProgramInstallOut:
    """Отмечает, что назначенная программа установлена на устройстве."""
    assignment = planning_service.mark_installed(db, patient.id, payload.assignment_id)
    if assignment is None or assignment.installed_at is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Назначенная программа не найдена",
        )
    return ProgramInstallOut(
        assignment_id=assignment.id,
        installed_at=assignment.installed_at,
    )


@router.post(
    "/sessions",
    response_model=SessionDetailOut,
    status_code=status.HTTP_201_CREATED,
)
def create_patient_session(
    payload: ClientSessionCreate,
    patient: User = Depends(require_patient),
    db: DbSession = Depends(get_db),
) -> SessionDetailOut:
    """Сохраняет сессию пациента; `patient_id` берётся из токена."""
    return save_session(db, patient.id, payload)


@router.get("/messages", response_model=list[ChatMessageOut])
def list_messages(
    patient: User = Depends(require_patient),
    db: DbSession = Depends(get_db),
) -> list[ChatMessageOut]:
    return chat_service.list_messages(db, patient.id)


@router.post(
    "/messages",
    response_model=ChatMessageOut,
    status_code=status.HTTP_201_CREATED,
)
def create_message(
    payload: ChatMessageCreateIn,
    patient: User = Depends(require_patient),
    db: DbSession = Depends(get_db),
) -> ChatMessageOut:
    return chat_service.create_message(db, patient.id, patient.id, payload)
