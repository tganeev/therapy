"""Кабинет врача: список пациентов и карточка пациента.

Доступ — только роль `doctor` (`app.api.deps.require_doctor`).
"""

import uuid
from collections import defaultdict
from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session as DbSession

from app.api.deps import require_doctor
from app.core.security import hash_password
from app.db.session import get_db
from app.models.planning import ProgramAssignment
from app.models.session import Session as SessionModel
from app.models.user import User
from app.schemas.app_settings import AppSettingsIn, AppSettingsOut
from app.schemas.chat import ChatMessageCreateIn, ChatMessageOut, ChatThreadOut
from app.schemas.patient import PatientDetailOut, PatientOverviewOut
from app.schemas.planning import (
    LoginSuggestionOut,
    PatientCreatedOut,
    PatientCreateIn,
    PilotAssignProgramIn,
    PilotSessionOut,
    ProgramAssignIn,
    ProgramDetailOut,
)
from app.schemas.session import SessionOut
from app.services import app_settings as app_settings_service
from app.services import chat as chat_service
from app.services import planning as planning_service
from app.services import rehab_program as rehab_service
from app.services.cabinet import patient_out, patient_overview
from app.services.planning import assign_program, program_detail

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

    assignments = _assignments_by_patient(db, [patient.id for patient in patients])
    overviews = [
        patient_overview(
            patient,
            sessions_by_patient[patient.id],
            assignment=assignments.get(patient.id),
        )
        for patient in patients
    ]
    overviews.sort(key=_last_session_key, reverse=True)
    return overviews


@router.get("/chats", response_model=list[ChatThreadOut])
def list_chats(db: DbSession = Depends(get_db)) -> list[ChatThreadOut]:
    return chat_service.chat_threads(db)


@router.get("/patients/{patient_id}/messages", response_model=list[ChatMessageOut])
def list_messages(
    patient_id: str,
    db: DbSession = Depends(get_db),
) -> list[ChatMessageOut]:
    patient = _patient_or_404(db, patient_id)
    return chat_service.list_messages(db, patient.id)


@router.post(
    "/patients/{patient_id}/messages",
    response_model=ChatMessageOut,
    status_code=status.HTTP_201_CREATED,
)
def create_message(
    patient_id: str,
    payload: ChatMessageCreateIn,
    db: DbSession = Depends(get_db),
    author: User = Depends(require_doctor),
) -> ChatMessageOut:
    patient = _patient_or_404(db, patient_id)
    return chat_service.create_message(db, patient.id, author.id, payload)


def _assignments_by_patient(
    db: DbSession, patient_ids: list[uuid.UUID]
) -> dict[uuid.UUID, ProgramAssignment]:
    """Активные назначения пациентов одним запросом (без N+1)."""
    if not patient_ids:
        return {}
    rows = (
        db.query(ProgramAssignment)
        .filter(
            ProgramAssignment.patient_id.in_(patient_ids),
            ProgramAssignment.ended_at.is_(None),
        )
        .order_by(ProgramAssignment.starts_on.desc())
        .all()
    )
    result: dict[uuid.UUID, ProgramAssignment] = {}
    for row in rows:
        result.setdefault(row.patient_id, row)  # самое свежее — первым
    return result


@router.get("/patients/suggest-login", response_model=LoginSuggestionOut)
def suggest_login(db: DbSession = Depends(get_db)) -> LoginSuggestionOut:
    """Свободный осмысленный логин для формы создания пациента."""
    try:
        login = planning_service.generate_unique_login(db)
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    return LoginSuggestionOut(login=login)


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
    assignment = planning_service.active_assignment(db, patient.id)
    return PatientDetailOut(
        patient=patient_out(patient, assignment),
        sessions=[SessionOut.model_validate(session) for session in sessions],
    )


def _patient_or_404(db: DbSession, patient_id: str) -> User:
    """Пациент по строковому UUID; 404 для не-UUID, не найденного и врача."""
    try:
        key = uuid.UUID(patient_id)
    except ValueError:
        raise _patient_not_found() from None
    patient = db.get(User, key)
    if patient is None or patient.role != "patient":
        raise _patient_not_found()
    return patient


@router.post(
    "/patients",
    response_model=PatientCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
def create_patient(payload: PatientCreateIn, db: DbSession = Depends(get_db)) -> PatientCreatedOut:
    """Создаёт пациента с ролью `patient` по логину и паролю.

    Без пароля сервер генерирует его сам. 409 — логин уже занят.
    """
    login = payload.login.strip().lower()
    if db.query(User).filter_by(login=login).one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Пользователь с таким логином уже существует",
        )
    password = payload.password or planning_service.generate_password()
    patient = User(
        login=login,
        password_hash=hash_password(password),
        full_name=login,
        role="patient",
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)
    return PatientCreatedOut(
        id=patient.id,
        login=patient.login,
        initial_password=password,
    )


@router.post(
    "/patients/{patient_id}/reset-password",
    response_model=PatientCreatedOut,
)
def reset_patient_password(
    patient_id: str,
    db: DbSession = Depends(get_db),
) -> PatientCreatedOut:
    """Генерирует новый пароль пациента и возвращает его один раз."""
    patient = _patient_or_404(db, patient_id)
    password = planning_service.generate_password()
    patient.password_hash = hash_password(password)
    db.commit()
    db.refresh(patient)
    return PatientCreatedOut(
        id=patient.id,
        login=patient.login,
        initial_password=password,
    )


@router.get("/patients/{patient_id}/program", response_model=ProgramDetailOut)
def get_program(patient_id: str, db: DbSession = Depends(get_db)) -> ProgramDetailOut:
    """Текущее назначение с шаблонами, планом и историей; 404 — нет назначения."""
    patient = _patient_or_404(db, patient_id)
    detail = program_detail(db, patient.id)
    if detail is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Программа не назначена")
    return detail


@router.put("/patients/{patient_id}/program", response_model=ProgramDetailOut)
def put_program(
    patient_id: str,
    payload: ProgramAssignIn,
    response: Response,
    db: DbSession = Depends(get_db),
    author: User = Depends(require_doctor),
) -> ProgramDetailOut:
    """Назначает программу: первое назначение — 201, переназначение — 200."""
    patient = _patient_or_404(db, patient_id)
    is_reassign = planning_service.active_assignment(db, patient.id) is not None
    assign_program(db, patient, payload, author)
    detail = program_detail(db, patient.id)
    if detail is None:  # pragma: no cover — назначать только что созданное
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Не удалось прочитать назначение",
        )
    response.status_code = status.HTTP_200_OK if is_reassign else status.HTTP_201_CREATED
    return detail


@router.post(
    "/patients/{patient_id}/assign-program",
    status_code=status.HTTP_204_NO_CONTENT,
)
def assign_pilot_program(
    patient_id: str,
    payload: PilotAssignProgramIn,
    db: DbSession = Depends(get_db),
    author: User = Depends(require_doctor),
) -> None:
    """Назначает пилотную программу на 120 дней по настройкам врача."""
    patient = _patient_or_404(db, patient_id)
    rehab_service.assign_stroke_program(db, patient, payload, author)
    return None


@router.get(
    "/patients/{patient_id}/sessions",
    response_model=list[PilotSessionOut],
)
def pilot_sessions(
    patient_id: str,
    from_date: date = Query(alias="from"),
    to_date: date = Query(alias="to"),
    db: DbSession = Depends(get_db),
) -> list[PilotSessionOut]:
    """Комплексы пациента за период: утро/вечер, план и факт."""
    patient = _patient_or_404(db, patient_id)
    if to_date < from_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="to должен быть не раньше from",
        )
    return rehab_service.pilot_sessions(db, patient.id, from_date, to_date)


@router.get("/settings/only-current-date", response_model=AppSettingsOut)
def get_only_current_date(db: DbSession = Depends(get_db)) -> AppSettingsOut:
    return AppSettingsOut(only_current_date=app_settings_service.get_only_current_date(db))


@router.put("/settings/only-current-date", response_model=AppSettingsOut)
def put_only_current_date(
    payload: AppSettingsIn,
    db: DbSession = Depends(get_db),
) -> AppSettingsOut:
    return AppSettingsOut(
        only_current_date=app_settings_service.set_only_current_date(
            db,
            payload.only_current_date,
        ),
    )
