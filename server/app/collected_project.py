"""
=============================================================================
Собранный код проекта (сгенерировано автоматически collect_project.sh)
=============================================================================

ВАЖНО:
  - Относительные импорты между модулями проекта удалены.
  - Все модули объединены в один файл (порядок — по эвристике).
  - Импорты из сторонних библиотек сохранены.
  - При необходимости порядок определений может требовать ручной правки.
=============================================================================
"""



# ======================================================================
# Модуль: app/core/config.py
# ======================================================================

"""Конфигурация приложения из переменных окружения (и файла .env)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Настройки приложения.

    Значения читаются из переменных окружения; локально можно использовать
    файл `.env` в корне репозитория (шаблон — `.env.example`).
    """

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # База данных (SQLAlchemy URL; в Docker Compose хост — `db`)
    database_url: str = "postgresql+psycopg://lfk:lfk@localhost:5432/lfk"

    # JWT
    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60 * 24 * 7  # 7 дней

    # CORS: источники веб-клиентов через запятую
    cors_origins: str = "http://localhost:5173,http://localhost:8080"

    # Логирование
    log_level: str = "INFO"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    """Кэшированный экземпляр настроек (singleton на процесс)."""
    return Settings()



# ======================================================================
# Модуль: app/db/session.py
# ======================================================================

"""Engine и сессии базы данных."""

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

settings = get_settings()

engine = create_engine(settings.database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """Зависимость FastAPI: сессия БД на запрос, закрытие в любом случае."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()



# ======================================================================
# Модуль: app/models/session.py
# ======================================================================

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



# ======================================================================
# Модуль: app/schemas/session.py
# ======================================================================

"""Схемы сессий.

Формат сводки повторяет `session_summary` эталонного движка
(docs/algo-spec.md §8), имена полей — snake_case REST-стиля
(docs/web-api-contract.md).
"""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class RepEvent(BaseModel):
    """Повтор: границы по времени, корректность и метрики на пике."""

    rep: int
    t_start_ms: int
    t_end_ms: int
    correct: bool
    metrics: dict[str, float]
    errors: list[str] = Field(default_factory=list)


class TechniqueEvent(BaseModel):
    """Событие техники (нарушение правила упражнения)."""

    rule: str
    prompt_key: str
    severity: Literal["warning"] = "warning"
    t_ms: int


RehabSlot = Literal["morning", "day", "evening"]


class SessionSummary(BaseModel):
    """Сводка сессии — формат `session_summary` (docs/algo-spec.md §8)."""

    exercise_id: str
    total_reps: int
    correct_reps: int
    correct_ratio: float | None
    rom: dict[str, list[float]]
    technique_counts: dict[str, int]
    tracking_lost_count: int
    tracked_ratio: float | None
    duration_ms: int
    summary_state: Literal["completed", "interrupted"]
    slot: RehabSlot | None = None
    systolic: int | None = Field(default=None, ge=50, le=300)
    diastolic: int | None = Field(default=None, ge=30, le=200)
    pulse: int | None = Field(default=None, ge=20, le=250)


class ClientSessionCreate(BaseModel):
    """Тело загрузки сессии; `patient_id` добавляет публичный контракт."""

    id: str
    exercise_id: str
    started_at: datetime
    device: Literal["android", "web"]
    summary: SessionSummary
    reps: list[RepEvent] = Field(default_factory=list)
    technique_events: list[TechniqueEvent] = Field(default_factory=list)


class SessionCreate(ClientSessionCreate):
    """Загрузка сессии клиентом (Android/веб).

    `id` генерирует клиент: повторный POST с тем же id идемпотентен.
    """

    patient_id: uuid.UUID


class SessionOut(BaseModel):
    """Сессия в списках (без повторов и событий техники)."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    patient_id: uuid.UUID
    exercise_id: str
    started_at: datetime
    device: str
    summary: SessionSummary


class SessionDetailOut(SessionOut):
    """Сессия в детальной выдаче."""

    reps: list[RepEvent]
    technique_events: list[TechniqueEvent]



# ======================================================================
# Модуль: app/api/deps.py
# ======================================================================

"""Зависимости FastAPI: текущий пользователь и проверка роли."""

import uuid

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session as DbSession

from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)

_UNAUTHORIZED_HEADERS = {"WWW-Authenticate": "Bearer"}


def _unauthorized(detail: str = "Требуется авторизация") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers=_UNAUTHORIZED_HEADERS,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: DbSession = Depends(get_db),
) -> User:
    """Пользователь по заголовку `Authorization: Bearer <jwt>`.

    401 — токена нет, он битый/протух или пользователь не найден: клиент по
    401 разлогинивает врача (см. `web/src/api/live.ts`).
    """
    if credentials is None:
        raise _unauthorized()
    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.InvalidTokenError:
        raise _unauthorized("Недействительный токен") from None
    try:
        user_id = uuid.UUID(str(payload.get("sub")))
    except (TypeError, ValueError):
        raise _unauthorized("Недействительный токен") from None
    user = db.get(User, user_id)
    if user is None:
        raise _unauthorized("Недействительный токен")
    return user


def require_doctor(user: User = Depends(get_current_user)) -> User:
    """Доступ только для роли `doctor` (иначе 403)."""
    if user.role != "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Требуется роль врача",
        )
    return user


def require_patient(user: User = Depends(get_current_user)) -> User:
    """Доступ только для роли `patient` (иначе 403)."""
    if user.role != "patient":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Требуется роль пациента",
        )
    return user



# ======================================================================
# Модуль: app/main.py
# ======================================================================

"""Точка входа FastAPI-приложения.

Запуск:
    uvicorn app.main:app --reload
"""

import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import auth, doctor, health, patient, sessions
from app.core.config import get_settings

settings = get_settings()
logging.basicConfig(level=settings.log_level.upper())


def create_app() -> FastAPI:
    """Фабрика приложения (используется в тестах и при запуске)."""
    app = FastAPI(
        title="Виртуальный инструктор ЛФК — API",
        version="0.1.0",
        description=(
            "Исследовательский MVP. Принимает метрики тренировок "
            "(повторы, углы, события техники) от Android/веб-клиентов и "
            "служит кабинетом врача. Исходное видео не передаётся и не "
            "хранится."
        ),
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health.router)
    app.include_router(auth.router, prefix="/api/v1")
    app.include_router(doctor.router, prefix="/api/v1")
    app.include_router(patient.router, prefix="/api/v1")
    app.include_router(sessions.router, prefix="/api/v1")
    return app


app = create_app()



# ======================================================================
# Модуль: app/api/v1/auth.py
# ======================================================================

"""Авторизация: вход по логину и паролю, выдача JWT."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DbSession

from app.core.security import create_access_token, dummy_verify, verify_password
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse

router = APIRouter(tags=["auth"])


def _invalid_credentials() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Неверный логин или пароль",
        headers={"WWW-Authenticate": "Bearer"},
    )


@router.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: DbSession = Depends(get_db)) -> TokenResponse:
    """Вход врача/пациента: 200 с токеном доступа, 401 при неверных данных.

    Логин сравнивается без учёта регистра (как в демо-режиме кабинета).
    """
    login_value = payload.login.strip().lower()
    user = db.query(User).filter_by(login=login_value).one_or_none()
    if user is None:
        # «Холостая» проверка bcrypt: время ответа не выдаёт наличие аккаунта.
        dummy_verify(payload.password)
        raise _invalid_credentials()
    if not verify_password(payload.password, user.password_hash):
        raise _invalid_credentials()
    return TokenResponse(
        access_token=create_access_token(subject=str(user.id), role=user.role),
        role=user.role,
        full_name=user.full_name,
        patient_id=user.id if user.role == "patient" else None,
    )



# ======================================================================
# Модуль: app/api/v1/doctor.py
# ======================================================================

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



# ======================================================================
# Модуль: app/api/v1/health.py
# ======================================================================

"""Healthcheck: статус API и доступность базы данных."""

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.db import session as db_session

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> JSONResponse:
    """200, если API и БД живы; 503, если БД недоступна."""
    try:
        with db_session.engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001 — любой сбой соединения = БД недоступна
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "database": "error"},
        )
    return JSONResponse(status_code=200, content={"status": "ok", "database": "ok"})



# ======================================================================
# Модуль: app/api/v1/patient.py
# ======================================================================

"""Пациентский контур: свои данные, программа, история и загрузка сессий."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DbSession

from app.api.deps import require_patient
from app.core.security import hash_password, verify_password
from app.db.session import get_db
from app.models.session import Session as SessionModel
from app.models.user import User
from app.schemas.patient_app import (
    PasswordChangeIn,
    PatientCabinetOverview,
    ProgramInstallIn,
    ProgramInstallOut,
)
from app.schemas.session import ClientSessionCreate, SessionDetailOut, SessionOut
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



# ======================================================================
# Модуль: app/api/v1/sessions.py
# ======================================================================

"""Загрузка сессий клиентами и детальный просмотр (кабинет врача)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DbSession
from fastapi.responses import JSONResponse

from app.api.deps import require_doctor
from app.db.session import get_db
from app.models.session import Session as SessionModel
from app.models.user import User
from app.schemas.session import SessionCreate, SessionDetailOut
from app.services.sessions import save_session

router = APIRouter()


@router.post(
    "/sessions",
    response_model=SessionDetailOut,
    status_code=status.HTTP_201_CREATED,
    tags=["sessions"],
)
def create_session(
    payload: SessionCreate, db: DbSession = Depends(get_db)
) -> SessionDetailOut | JSONResponse:
    """Идемпотентная загрузка сессии: `id` генерирует клиент.

    201 — сессия создана, 200 — обновлена (повтор с тем же id),
    404 — пациент не найден.
    """
    if db.get(User, payload.patient_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Пациент не найден")
    return save_session(db, payload.patient_id, payload)


@router.get(
    "/doctor/sessions/{session_id}",
    response_model=SessionDetailOut,
    tags=["doctor"],
    dependencies=[Depends(require_doctor)],
)
def get_session(session_id: str, db: DbSession = Depends(get_db)) -> SessionModel:
    """Детальная сессия: сводка, повторы и события техники."""
    session = db.get(SessionModel, session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Сессия не найдена")
    return session



# ======================================================================
# Модуль: app/core/security.py
# ======================================================================

"""Пароли (bcrypt) и токены доступа (JWT, HS256).

Зависимости по контракту — `docs/web-api-contract.md`, раздел «Авторизация».
"""

from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

from app.core.config import get_settings

settings = get_settings()

# bcrypt работает не более чем с 72 байтами пароля; bcrypt 5.x падает на
# длинном входе, поэтому обрезаем явно.
_MAX_PASSWORD_BYTES = 72

# Валидный bcrypt-хеш, который не совпадёт ни с одним реальным паролем.
# Нужен для «холостой» проверки при неизвестном логине: время ответа не
# должно выдавать наличие аккаунта.
_DUMMY_PASSWORD_HASH = "$2b$12$bXrO4wAQI/0AL/ILtkBAUeNEHddjHsD8fcQKZNuvLBb7MspMk0PH2"


def _password_bytes(password: str) -> bytes:
    return password.encode("utf-8")[:_MAX_PASSWORD_BYTES]


def hash_password(password: str) -> str:
    """bcrypt-хеш пароля."""
    return bcrypt.hashpw(_password_bytes(password), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Проверка пароля против bcrypt-хеша; битый хеш — `False`, не исключение."""
    try:
        return bcrypt.checkpw(_password_bytes(password), password_hash.encode("utf-8"))
    except ValueError:
        return False


def dummy_verify(password: str) -> None:
    """«Холостая» проверка пароля: выравнивает время ответа `login`."""
    verify_password(password, _DUMMY_PASSWORD_HASH)


def create_access_token(subject: str, role: str) -> str:
    """JWT (HS256): `sub` — id пользователя, `role` — роль, `exp` — из настроек."""
    now = datetime.now(UTC)
    payload = {
        "sub": subject,
        "role": role,
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expires_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """Разбор и проверка подписи/срока токена.

    Бросает `jwt.InvalidTokenError` при любой проблеме (битый, протухший,
    подписанный другим секретом).
    """
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])



# ======================================================================
# Модуль: app/db/base.py
# ======================================================================

"""Базовый класс ORM-моделей (SQLAlchemy 2.x)."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """База для всех моделей. Alembic видит метаданные через `Base.metadata`."""



# ======================================================================
# Модуль: app/models/planning.py
# ======================================================================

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



# ======================================================================
# Модуль: app/models/program.py
# ======================================================================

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



# ======================================================================
# Модуль: app/models/user.py
# ======================================================================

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
    login: Mapped[str] = mapped_column(String(255), unique=True, index=True)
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



# ======================================================================
# Модуль: app/rehab_program.py
# ======================================================================

"""Константы программы реабилитации после инсульта."""

STROKE_PROGRAM_ID = "stroke-rehabilitation-120"
STROKE_PROGRAM_TITLE = "Реабилитация после инсульта"
STROKE_PROGRAM_DESCRIPTION = (
    "120-дневная программа восстановления мелкой моторики рук. "
    "Каждый день включает утренний, дневной и вечерний комплексы упражнений."
)

SLOTS = (
    ("morning", "08:00:00", "Утренний"),
    ("day", "13:00:00", "Дневной"),
    ("evening", "19:00:00", "Вечерний"),
)

EXERCISES = (
    ("ex1", "Сжатие кулака"),
    ("ex2", "Веер"),
    ("ex3", "Когти"),
    ("ex4", "Подушечки"),
    ("ex5", "Стена"),
    ("ex6", "Пианино"),
    ("ex7", "Замер давления и пульса"),
)

MEASUREMENT_EXERCISE_ID = "ex7"
EXERCISE_IDS = tuple(exercise_id for exercise_id, _ in EXERCISES)

DIFFICULTIES = ("EASY", "MEDIUM", "HARD")

THRESHOLD_FIELDS = (
    "gesture_stable_ms",
    "extension_ratio",
    "fan_open_ratio",
    "fan_close_ratio",
    "claw_fist_ratio",
    "claw_straight_ratio",
    "thumb_touch_distance",
    "piano_touch_distance",
    "wall_stable_frames",
    "wall_lift_delta",
    "wall_thumb_delta",
    "wall_release_delta",
    "wall_thumb_release_delta",
    "wall_down_delta",
)

DEFAULT_THRESHOLDS = {
    "gesture_stable_ms": 300,
    "extension_ratio": 1.20,
    "fan_open_ratio": 1.70,
    "fan_close_ratio": 1.52,
    "claw_fist_ratio": 0.90,
    "claw_straight_ratio": 1.80,
    "thumb_touch_distance": 0.05,
    "piano_touch_distance": 0.025,
    "wall_stable_frames": 6,
    "wall_lift_delta": 0.04,
    "wall_thumb_delta": 0.10,
    "wall_release_delta": 0.02,
    "wall_thumb_release_delta": 0.05,
    "wall_down_delta": 0.05,
}

EASY_THRESHOLDS = {
    "gesture_stable_ms": 180,
    "extension_ratio": 1.10,
    "fan_open_ratio": 1.55,
    "fan_close_ratio": 1.62,
    "claw_fist_ratio": 1.00,
    "claw_straight_ratio": 1.60,
    "thumb_touch_distance": 0.07,
    "piano_touch_distance": 0.035,
    "wall_stable_frames": 4,
    "wall_lift_delta": 0.03,
    "wall_thumb_delta": 0.075,
    "wall_release_delta": 0.015,
    "wall_thumb_release_delta": 0.035,
    "wall_down_delta": 0.07,
}

HARD_THRESHOLDS = {
    "gesture_stable_ms": 450,
    "extension_ratio": 1.35,
    "fan_open_ratio": 1.85,
    "fan_close_ratio": 1.42,
    "claw_fist_ratio": 0.80,
    "claw_straight_ratio": 2.00,
    "thumb_touch_distance": 0.035,
    "piano_touch_distance": 0.018,
    "wall_stable_frames": 9,
    "wall_lift_delta": 0.055,
    "wall_thumb_delta": 0.13,
    "wall_release_delta": 0.03,
    "wall_thumb_release_delta": 0.065,
    "wall_down_delta": 0.035,
}

THRESHOLDS_BY_DIFFICULTY = {
    "EASY": EASY_THRESHOLDS,
    "MEDIUM": DEFAULT_THRESHOLDS,
    "HARD": HARD_THRESHOLDS,
}


def thresholds_for(difficulty: str) -> dict[str, int | float]:
    return dict(THRESHOLDS_BY_DIFFICULTY.get(difficulty, DEFAULT_THRESHOLDS))


def default_settings() -> dict:
    exercises = []
    for exercise_id, name in EXERCISES:
        is_measurement = exercise_id == MEASUREMENT_EXERCISE_ID
        exercises.append(
            {
                "exercise_id": exercise_id,
                "name": name,
                "sets": 1 if is_measurement else 2,
                "reps": 1 if is_measurement else 5,
                "rest_seconds": 0 if is_measurement else 10,
                "difficulty": "MEDIUM",
                "use_custom_thresholds": False,
                "custom_thresholds": thresholds_for("MEDIUM"),
            }
        )

    def complex_exercises() -> list[dict]:
        return [dict(item, custom_thresholds=dict(item["custom_thresholds"])) for item in exercises]

    return {
        "duration_days": 120,
        "exercises": exercises,
        "complexes": {
            key: {"enabled": True, "exercises": complex_exercises()} for key, _, _ in SLOTS
        },
    }



# ======================================================================
# Модуль: app/schemas/auth.py
# ======================================================================

"""Схемы авторизации (docs/web-api-contract.md, раздел «Авторизация»)."""

import uuid
from typing import Literal

from pydantic import BaseModel, model_validator


class LoginRequest(BaseModel):
    """Учётные данные для входа (логин и пароль)."""

    login: str
    password: str

    @model_validator(mode="before")
    @classmethod
    def _accept_legacy_email(cls, data: object) -> object:
        """Временно принимаем `email` от кэшированных старых сборок SPA."""
        if isinstance(data, dict) and "login" not in data and "email" in data:
            return {**data, "login": data["email"]}
        return data


class TokenResponse(BaseModel):
    """Ответ на успешный вход: токен доступа и данные пользователя."""

    access_token: str
    token_type: Literal["bearer"] = "bearer"
    role: Literal["doctor", "patient"]
    full_name: str
    # Для роли `patient` — id пациента; у врача null.
    patient_id: uuid.UUID | None = None



# ======================================================================
# Модуль: app/schemas/patient.py
# ======================================================================

"""Схемы кабинета врача: пациент, программа и агрегаты дашборда.

Форма ответов — контракт `docs/web-api-contract.md` (разделы «Список
пациентов» и «Пациент»); типы фронтенда — `web/src/api/types.ts`.
"""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.session import SessionOut


class ProgramExerciseOut(BaseModel):
    """Упражнение программы: частота сессий и целевые повторы."""

    exercise_id: str
    sessions_per_week: int
    target_reps: int


class TrainingProgramOut(BaseModel):
    """Назначенная пациенту программа."""

    id: str
    title: str
    assigned_at: date
    period_weeks: int
    exercises: list[ProgramExerciseOut]
    installed_at: datetime | None = None


class PatientOut(BaseModel):
    """Пациент в кабинете врача."""

    id: uuid.UUID
    full_name: str
    login: str
    # Новые пациенты создаются только по логину/паролю — год неизвестен.
    birth_year: int | None
    program: TrainingProgramOut | None


class PatientTotals(BaseModel):
    """Итоги по всей истории пациента."""

    sessions: int
    total_reps: int
    correct_reps: int
    correct_ratio: float | None
    avg_tracked_ratio: float | None


ProgramStatus = Literal["Назначена", "Установлена", "В процессе", "Выполнена"]


class PatientOverviewOut(BaseModel):
    """Строка списка пациентов: агрегаты + последняя сессия."""

    patient: PatientOut
    last_session: SessionOut | None
    totals: PatientTotals
    program_completion: float | None
    today_completed: int = 0
    today_total: int = 0
    program_status: ProgramStatus | None = None
    strike: int = 0
    miss: int = 0


class PatientDetailOut(BaseModel):
    """Карточка пациента: программа и вся история сессий."""

    patient: PatientOut
    sessions: list[SessionOut]



# ======================================================================
# Модуль: app/schemas/patient_app.py
# ======================================================================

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



# ======================================================================
# Модуль: app/schemas/planning.py
# ======================================================================

"""Схемы планирования: назначение программы, шаблоны и план по датам.

Форма ответов — контракт `docs/web-api-contract.md` (разделы «Создание
пациента», «Назначение программы»). Типы фронтенда — `web/src/api/types.ts`.
"""

import uuid
from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.rehab_program import EXERCISE_IDS, SLOTS, default_settings, thresholds_for

RehabSlot = Literal["morning", "day", "evening"]

# Допустимые границы: защита от опечаток в UI, не медицинские ограничения.
MAX_SETS = 20
MAX_REPS_PER_SET = 50
MAX_PERIOD_WEEKS = 52


class SessionTemplateExerciseIn(BaseModel):
    """Упражнение в шаблоне занятия (вход)."""

    exercise_id: str = Field(min_length=1, max_length=64)
    sets: int = Field(ge=1, le=MAX_SETS)
    reps_per_set: int = Field(ge=1, le=MAX_REPS_PER_SET)
    order_in_session: int = Field(ge=1)


class SessionTemplateIn(BaseModel):
    """Шаблон занятия (вход): упражнения, дни недели, время, номер."""

    seq_no: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=100)
    time_of_day: time
    days_of_week: list[int] = Field(min_length=1, max_length=7)
    exercises: list[SessionTemplateExerciseIn] = Field(min_length=1)


class PlannedSessionExerciseIn(BaseModel):
    """Упражнение в запланированном занятии (вход, при ручной правке)."""

    exercise_id: str = Field(min_length=1, max_length=64)
    sets: int = Field(ge=1, le=MAX_SETS)
    reps_per_set: int = Field(ge=1, le=MAX_REPS_PER_SET)
    order_in_session: int = Field(ge=1)


class PlannedSessionIn(BaseModel):
    """Запланированное занятие (вход, при ручной правке сгенерированного плана)."""

    date: date
    order_in_day: int = Field(ge=1, default=1)
    time_of_day: time
    seq_no: int = Field(ge=1)
    note: str | None = None
    exercises: list[PlannedSessionExerciseIn] = Field(min_length=1)


class ExerciseThresholdsIn(BaseModel):
    gesture_stable_ms: int = Field(ge=50, le=2000)
    extension_ratio: float = Field(ge=0.1, le=10)
    fan_open_ratio: float = Field(ge=0.1, le=10)
    fan_close_ratio: float = Field(ge=0.1, le=10)
    claw_fist_ratio: float = Field(ge=0.1, le=10)
    claw_straight_ratio: float = Field(ge=0.1, le=10)
    thumb_touch_distance: float = Field(ge=0, le=1)
    piano_touch_distance: float = Field(ge=0, le=1)
    wall_stable_frames: int = Field(ge=1, le=30)
    wall_lift_delta: float = Field(ge=0, le=1)
    wall_thumb_delta: float = Field(ge=0, le=1)
    wall_release_delta: float = Field(ge=0, le=1)
    wall_thumb_release_delta: float = Field(ge=0, le=1)
    wall_down_delta: float = Field(ge=0, le=1)


class RehabExerciseSettingsIn(BaseModel):
    exercise_id: str = Field(pattern=r"^ex[1-7]$")
    name: str = Field(min_length=1, max_length=100)
    sets: int = Field(ge=1, le=20)
    reps: int = Field(ge=1, le=50)
    rest_seconds: int = Field(ge=0, le=300)
    difficulty: Literal["EASY", "MEDIUM", "HARD"]
    use_custom_thresholds: bool = False
    custom_thresholds: ExerciseThresholdsIn = Field(
        default_factory=lambda: ExerciseThresholdsIn.model_validate(thresholds_for("MEDIUM"))
    )


class RehabComplexSettingsIn(BaseModel):
    """Один комплекс: утренний, дневной или вечерний."""

    enabled: bool = True
    exercises: list[RehabExerciseSettingsIn] = Field(
        default_factory=lambda: [
            RehabExerciseSettingsIn.model_validate(item) for item in default_settings()["exercises"]
        ]
    )

    @field_validator("exercises")
    @classmethod
    def check_exercises(cls, value: list[RehabExerciseSettingsIn]) -> list[RehabExerciseSettingsIn]:
        expected = set(EXERCISE_IDS)
        ids = [item.exercise_id for item in value]
        if len(ids) != len(set(ids)) or not set(ids).issubset(expected):
            raise ValueError(f"exercises: ожидались {', '.join(EXERCISE_IDS)} без повторов")
        return value


class RehabProgramSettingsIn(BaseModel):
    duration_days: int = Field(default=120, ge=1, le=365)
    complexes: dict[RehabSlot, RehabComplexSettingsIn] = Field(
        default_factory=lambda: {
            key: RehabComplexSettingsIn.model_validate(value)
            for key, value in default_settings()["complexes"].items()
        }
    )
    exercises: list[RehabExerciseSettingsIn] | None = None

    @model_validator(mode="before")
    @classmethod
    def legacy_exercises(cls, data):
        if isinstance(data, BaseModel):
            data = data.model_dump()
        if not isinstance(data, dict) or "complexes" in data:
            return data
        exercises = data.get("exercises")
        if not isinstance(exercises, list):
            return data
        defaults = {item["exercise_id"]: item for item in default_settings()["exercises"]}
        normalized = []
        for item in exercises:
            if isinstance(item, BaseModel):
                item = item.model_dump()
            if not isinstance(item, dict):
                normalized.append(item)
                continue
            normalized.append({**defaults.get(item.get("exercise_id"), {}), **item})
        return {
            **data,
            "exercises": normalized,
            "complexes": {slot: {"enabled": True, "exercises": normalized} for slot, _, _ in SLOTS},
        }

    @field_validator("complexes")
    @classmethod
    def check_complexes(cls, value: dict[RehabSlot, RehabComplexSettingsIn]):
        if set(value) != {"morning", "day", "evening"}:
            raise ValueError("complexes: нужны morning, day и evening")
        enabled = [
            complex_settings for complex_settings in value.values() if complex_settings.enabled
        ]
        if not enabled:
            raise ValueError("complexes: нужно включить хотя бы один комплекс")
        if any(not complex_settings.exercises for complex_settings in enabled):
            raise ValueError("complexes: в каждом включённом комплексе должно быть упражнение")
        return value


class PilotAssignProgramIn(BaseModel):
    start_date: date
    settings: RehabProgramSettingsIn = Field(
        default_factory=lambda: RehabProgramSettingsIn.model_validate(default_settings())
    )


class ProgramAssignIn(BaseModel):
    """Назначение программы: заголовок, период, шаблоны и (опционально) план.

    Если `planned_sessions` не задан — сервер генерирует план из шаблонов.
    Если задан — используется как есть (врач отредактировал вручную).
    """

    title: str = Field(min_length=1, max_length=255)
    period_weeks: int = Field(ge=1, le=MAX_PERIOD_WEEKS)
    starts_on: date
    templates: list[SessionTemplateIn] = Field(min_length=1)
    planned_sessions: list[PlannedSessionIn] | None = None
    settings: RehabProgramSettingsIn | None = None
    future_action: str | None = Field(
        default="replace",
        description="При переназначении: replace | keep_until_period_end | cancel",
    )


# ---------------- ответы ----------------


class SessionTemplateExerciseOut(BaseModel):
    """Упражнение в шаблоне (ответ)."""

    exercise_id: str
    sets: int
    reps_per_set: int
    order_in_session: int


class SessionTemplateOut(BaseModel):
    """Шаблон занятия (ответ)."""

    id: uuid.UUID
    seq_no: int
    title: str
    time_of_day: time
    days_of_week: list[int]
    exercises: list[SessionTemplateExerciseOut]


class PlannedSessionExerciseOut(BaseModel):
    """Упражнение в запланированном занятии (ответ)."""

    exercise_id: str
    sets: int
    reps_per_set: int
    order_in_session: int


class PlannedSessionOut(BaseModel):
    """Запланированное занятие (ответ)."""

    id: uuid.UUID
    date: date
    order_in_day: int
    time_of_day: time
    seq_no: int
    note: str | None
    exercises: list[PlannedSessionExerciseOut]


class ProgramAssignmentOut(BaseModel):
    """Версия назначения без вложенных шаблонов и сессий."""

    id: uuid.UUID
    title: str
    period_weeks: int
    starts_on: date
    ended_at: date | None
    created_at: date | None = None
    installed_at: datetime | None = None
    settings: RehabProgramSettingsIn | None = None


class ProgramDetailOut(BaseModel):
    """Текущее назначение с шаблонами, планом и историей версий."""

    assignment: ProgramAssignmentOut
    templates: list[SessionTemplateOut]
    planned_sessions: list[PlannedSessionOut]
    history: list[ProgramAssignmentOut]


class PilotSessionOut(BaseModel):
    id: str
    date: date
    slot: RehabSlot
    status: Literal["COMPLETED", "PENDING"]
    duration_seconds: int | None = None
    systolic: int | None = None
    diastolic: int | None = None
    pulse: int | None = None
    reps_done: int | None = None
    reps_plan: int | None = None


class PatientCreateIn(BaseModel):
    """Создание пациента врачом: осмысленный логин; пароль может быть пустым.

    Если пароль не передан, сервер сгенерирует его (как в пилотной форме).
    """

    login: str = Field(min_length=6, max_length=24, pattern=r"^[a-z][a-z]+$")
    password: str | None = Field(default=None, min_length=1, max_length=255)


class LoginSuggestionOut(BaseModel):
    """Свободный осмысленный логин (например, `kindstep`)."""

    login: str


class PatientCreatedOut(BaseModel):
    """Ответ на создание пациента.

    `initial_password` — введённый врачом или сгенерированный пароль,
    возвращается один раз для передачи пациенту; повторно получить нельзя.
    """

    id: uuid.UUID
    login: str
    role: Literal["patient"] = "patient"
    initial_password: str



# ======================================================================
# Модуль: app/services/cabinet.py
# ======================================================================

"""Агрегаты кабинета врача.

Математика повторяет демо-адаптер фронтенда 1:1
(`web/src/lib/aggregates.ts`): live- и демо-режимы кабинета должны показывать
одну и ту же динамику, расхождение сразу видно на защите.
"""

import math
from collections import defaultdict
from datetime import date

from app.models.planning import ProgramAssignment
from app.models.session import Session as SessionModel
from app.models.user import User
from app.schemas.patient import (
    PatientOut,
    PatientOverviewOut,
    PatientTotals,
    ProgramExerciseOut,
    TrainingProgramOut,
)
from app.schemas.session import SessionOut
from app.services import rehab_program as rehab_service


def program_from_assignment(assignment: ProgramAssignment) -> TrainingProgramOut:
    """Программа из нового назначения: агрегат по уникальным упражнениям.

    В плане одно упражнение может встречаться в нескольких шаблонах с разными
    подходами. Для списка пациентов достаточно одной строки на упражнение:
    берём максимальные `sets` и `reps_per_set` (самый требовательный вариант),
    дни недели — объединение по всем шаблонам.
    """
    sets_by_exercise: dict[str, int] = {}
    reps_by_exercise: dict[str, int] = {}
    days_by_exercise: dict[str, set[int]] = defaultdict(set)
    for template in assignment.templates:
        for item in template.exercises:
            key = item.exercise_id
            sets_by_exercise[key] = max(sets_by_exercise.get(key, 0), item.sets)
            reps_by_exercise[key] = max(reps_by_exercise.get(key, 0), item.reps_per_set)
            days_by_exercise[key].update(template.days_of_week or [])

    return TrainingProgramOut(
        id=str(assignment.id),
        title=assignment.title,
        assigned_at=assignment.starts_on,
        period_weeks=assignment.period_weeks,
        installed_at=assignment.installed_at,
        exercises=[
            ProgramExerciseOut(
                exercise_id=exercise_id,
                sessions_per_week=len(days_by_exercise.get(exercise_id, set())),
                target_reps=sets_by_exercise[exercise_id] * reps_by_exercise[exercise_id],
            )
            for exercise_id in sorted(sets_by_exercise)
        ],
    )


def patient_out(patient: User, assignment: ProgramAssignment | None = None) -> PatientOut:
    """Пациент с назначенной программой.

    Приоритет — новое назначение (`program_assignments`); если его нет,
    используется legacy-программа (`users.program_id`) для обратной
    совместимости с демо-данными и старыми тестами.
    """
    if assignment is not None:
        return PatientOut(
            id=patient.id,
            full_name=patient.full_name,
            login=patient.login,
            birth_year=patient.birth_year,
            program=program_from_assignment(assignment),
        )

    program = patient.program
    assigned_at = patient.program_assigned_at
    enrolled = program is not None and assigned_at is not None
    return PatientOut(
        id=patient.id,
        full_name=patient.full_name,
        birth_year=patient.birth_year,
        login=patient.login,
        program=(
            TrainingProgramOut(
                id=program.id,
                title=program.title,
                assigned_at=assigned_at,
                period_weeks=program.period_weeks,
                exercises=[
                    ProgramExerciseOut(
                        exercise_id=item.exercise_id,
                        sessions_per_week=item.sessions_per_week,
                        target_reps=item.target_reps,
                    )
                    for item in program.exercises
                ],
            )
            if enrolled
            else None
        ),
    )


def session_totals(sessions: list[SessionModel]) -> PatientTotals:
    """Суммы по сводкам сессий (аналог `sessionTotals`)."""
    total_reps = sum(session.summary.get("total_reps", 0) for session in sessions)
    correct_reps = sum(session.summary.get("correct_reps", 0) for session in sessions)
    tracked = [
        ratio
        for ratio in (session.summary.get("tracked_ratio") for session in sessions)
        if ratio is not None
    ]
    return PatientTotals(
        sessions=len(sessions),
        total_reps=total_reps,
        correct_reps=correct_reps,
        correct_ratio=correct_reps / total_reps if total_reps > 0 else None,
        avg_tracked_ratio=sum(tracked) / len(tracked) if tracked else None,
    )


def program_completion(
    patient: User,
    sessions: list[SessionModel],
    today: date | None = None,
) -> float | None:
    """Доля выполнения программы на дату `today` (аналог `programCompletion`).

    План растёт от даты назначения (по прошедшим неделям, не больше полного
    периода), факт — сессии упражнений программы с даты назначения.
    `None` — программы нет или план ещё нулевой (назначена сегодня).
    """
    program = patient.program
    assigned_at = patient.program_assigned_at
    if program is None or assigned_at is None or not program.exercises:
        return None

    today = today or date.today()
    elapsed_days = max(0, (today - assigned_at).days)
    elapsed_weeks = min(math.ceil(elapsed_days / 7), program.period_weeks)

    done = 0
    planned = 0
    for exercise in program.exercises:
        done += sum(
            1
            for session in sessions
            if session.exercise_id == exercise.exercise_id
            and session.started_at.date() >= assigned_at
        )
        planned += exercise.sessions_per_week * elapsed_weeks
    if planned == 0:
        return None
    return min(1.0, done / planned)


def planned_completion(
    assignment: ProgramAssignment,
    sessions: list[SessionModel],
    today: date | None = None,
) -> float | None:
    """Выполнение плана на дату `today`: доля закрытых плановых упражнений.

    Считается по `planned_sessions`: план закрыт, если на дату занятия
    (<= today) есть факт-сессия с тем же `exercise_id`. Учитываются только
    занятия «не в будущем» — иначе процент всегда был бы занижен.

    `None`, если в плане ещё нет прошедших или сегодняшних занятий.
    """
    today = today or date.today()
    done_exercise_ids = {(session.started_at.date(), session.exercise_id) for session in sessions}

    planned = 0
    done = 0
    for planned_session in assignment.planned_sessions:
        if planned_session.date > today:
            continue
        for item in planned_session.exercises:
            planned += 1
            if (planned_session.date, item.exercise_id) in done_exercise_ids:
                done += 1
    if planned == 0:
        return None
    return min(1.0, done / planned)


def patient_overview(
    patient: User,
    sessions: list[SessionModel],
    today: date | None = None,
    assignment: ProgramAssignment | None = None,
) -> PatientOverviewOut:
    """Строка списка пациентов: агрегаты + последняя сессия (аналог `patientOverview`).

    Если передано новое назначение — процент считается по плану
    (`planned_completion`); иначе используется legacy-математика.
    """
    ordered = sorted(sessions, key=lambda session: session.started_at, reverse=True)
    if assignment is not None:
        completion = planned_completion(assignment, ordered, today)
        if completion is None:
            # План есть, но прошедших занятий ещё нет (назначен на будущее).
            completion = 0.0
    else:
        completion = program_completion(patient, ordered, today)
    strike, miss = (
        rehab_service.streak_stats(assignment, ordered, today)
        if assignment is not None
        else (0, 0)
    )
    return PatientOverviewOut(
        patient=patient_out(patient, assignment),
        last_session=SessionOut.model_validate(ordered[0]) if ordered else None,
        totals=session_totals(ordered),
        program_completion=completion,
        today_completed=(
            rehab_service.completed_complexes_today(assignment, ordered, today)
            if assignment is not None
            else 0
        ),
        today_total=(
            rehab_service.enabled_complex_count(assignment) if assignment is not None else 0
        ),
        program_status=rehab_service.program_status(assignment, ordered, today),
        strike=strike,
        miss=miss,
    )



# ======================================================================
# Модуль: app/services/planning.py
# ======================================================================

"""Планирование: генерация плана из шаблонов, назначение, пароли пациентов.

Генерация: для каждого шаблона берём его `days_of_week` (1..7, пн=1) и
разворачиваем на `period_weeks` недель от `starts_on`. В один день может
попасть несколько шаблонов — им присваивается `order_in_day` 1, 2, 3…
`seq_no` — сквозной номер сессии от старта лечения; при переназначении
продолжается, не сбрасывается.
"""

import secrets
import uuid
from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session as DbSession

from app.models.planning import (
    PlannedSession,
    PlannedSessionExercise,
    ProgramAssignment,
    SessionTemplate,
    SessionTemplateExercise,
)
from app.models.user import User
from app.schemas.planning import (
    PlannedSessionExerciseOut,
    PlannedSessionOut,
    ProgramAssignIn,
    ProgramAssignmentOut,
    ProgramDetailOut,
    SessionTemplateExerciseOut,
    SessionTemplateOut,
)

# Пароль: 12 символов, латиница + цифры, без похожих друг на друга
# (0/O, 1/l/I) — чтобы врач мог продиктовать его по телефону.
_PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"
_PASSWORD_LENGTH = 12


def generate_password() -> str:
    """Случайный пароль для нового пациента."""
    return "".join(secrets.choice(_PASSWORD_ALPHABET) for _ in range(_PASSWORD_LENGTH))


# Осмысленные логины из пары слов: kindstep, bravemove, gentlecare...
_LOGIN_PREFIXES = (
    "kind",
    "brave",
    "gentle",
    "smart",
    "bright",
    "calm",
    "strong",
    "happy",
    "steady",
    "active",
    "care",
    "move",
    "vital",
    "fresh",
    "light",
    "warm",
)
_LOGIN_SUFFIXES = (
    "step",
    "move",
    "care",
    "life",
    "flow",
    "body",
    "mind",
    "fit",
    "health",
    "balance",
    "friend",
    "path",
    "start",
    "helper",
    "progress",
)
_LOGIN_ATTEMPTS = 20


def generate_login() -> str:
    """Читаемый логин вида «прилагательное + существительное»."""
    return f"{secrets.choice(_LOGIN_PREFIXES)}{secrets.choice(_LOGIN_SUFFIXES)}"


def generate_unique_login(db: DbSession) -> str:
    """Свободный логин; после 10 неудачных попыток — RuntimeError."""
    for _ in range(_LOGIN_ATTEMPTS):
        login = generate_login()
        if db.query(User.id).filter(User.login == login).first() is None:
            return login
    raise RuntimeError("Не удалось сгенерировать свободный логин")


def active_assignment(db: DbSession, patient_id: uuid.UUID) -> ProgramAssignment | None:
    """Текущее (не закрытое) назначение пациента."""
    return (
        db.query(ProgramAssignment)
        .filter(
            ProgramAssignment.patient_id == patient_id,
            ProgramAssignment.ended_at.is_(None),
        )
        .order_by(ProgramAssignment.starts_on.desc())
        .first()
    )


def mark_installed(
    db: DbSession,
    patient_id: uuid.UUID,
    assignment_id: uuid.UUID | None = None,
) -> ProgramAssignment | None:
    """Отмечает установку активного назначения на устройстве пациента."""
    query = db.query(ProgramAssignment).filter(
        ProgramAssignment.patient_id == patient_id,
        ProgramAssignment.ended_at.is_(None),
    )
    if assignment_id is not None:
        query = query.filter(ProgramAssignment.id == assignment_id)
    assignment = query.order_by(ProgramAssignment.starts_on.desc()).first()
    if assignment is None:
        return None
    assignment.installed_at = datetime.now()
    db.commit()
    db.refresh(assignment)
    return assignment


def assignment_history(db: DbSession, patient_id: uuid.UUID) -> list[ProgramAssignment]:
    """Все назначения пациента, новые сверху."""
    return (
        db.query(ProgramAssignment)
        .filter(ProgramAssignment.patient_id == patient_id)
        .order_by(ProgramAssignment.starts_on.desc(), ProgramAssignment.created_at.desc())
        .all()
    )


def next_seq_no(db: DbSession, patient_id: uuid.UUID) -> int:
    """Следующий сквозной номер сессии для пациента (1, если плана не было)."""
    last = (
        db.query(PlannedSession.seq_no)
        .filter(PlannedSession.patient_id == patient_id)
        .order_by(PlannedSession.seq_no.desc())
        .first()
    )
    return (last[0] + 1) if last else 1


def _weeks_dates(starts_on: date, period_weeks: int, days_of_week: list[int]) -> list[date]:
    """Все даты периода, попадающие на указанные дни недели.

    `starts_on` считается первым днём первой недели: неделя N — это
    `starts_on + 7*(N-1)` … `+6`. Дни недели — ISO (пн=1).
    """
    result: list[date] = []
    for week in range(period_weeks):
        week_start = starts_on + timedelta(days=7 * week)
        for offset in range(7):
            day = week_start + timedelta(days=offset)
            if day.isoweekday() in days_of_week:
                result.append(day)
    return sorted(set(result))


def generate_plan(
    assignment: ProgramAssignment,
    templates: list[SessionTemplate],
    start_seq: int,
) -> list[PlannedSession]:
    """Разворачивает шаблоны в план по конкретным датам.

    Порядок нумерации: **хронологический** — сначала по дате, затем по
    времени занятия, затем по `seq_no` шаблона. Поэтому `seq_no` у плана
    монотонно растёт с датой, даже если шаблоны заданы не по порядку.

    `order_in_day` — позиция занятия внутри дня (1, 2, 3…).
    """
    per_day: dict[date, list[SessionTemplate]] = {}
    for template in templates:
        for day in _weeks_dates(
            assignment.starts_on, assignment.period_weeks, template.days_of_week
        ):
            per_day.setdefault(day, []).append(template)

    planned: list[PlannedSession] = []
    seq = start_seq
    for day in sorted(per_day):
        # В пределах дня — по времени занятия, затем по номеру шаблона.
        entries = sorted(per_day[day], key=lambda row: (row.time_of_day, row.seq_no))
        for order, template in enumerate(entries, start=1):
            planned.append(
                PlannedSession(
                    assignment_id=assignment.id,
                    template_id=template.id,
                    patient_id=assignment.patient_id,
                    date=day,
                    order_in_day=order,
                    time_of_day=template.time_of_day,
                    seq_no=seq,
                    exercises=[
                        PlannedSessionExercise(
                            exercise_id=item.exercise_id,
                            sets=item.sets,
                            reps_per_set=item.reps_per_set,
                            order_in_session=item.order_in_session,
                        )
                        for item in template.exercises
                    ],
                )
            )
            seq += 1
    return planned


def _check_days(days: list[int]) -> None:
    """Валидация дней недели: 1..7 без повторов."""
    if not days or any(day < 1 or day > 7 for day in days):
        raise ValueError("days_of_week: ожидались числа 1..7")
    if len(set(days)) != len(days):
        raise ValueError("days_of_week: дни не должны повторяться")


def _templates_from_payload(payload: ProgramAssignIn) -> list[SessionTemplate]:
    """Несохранённые шаблоны из payload (без привязки к assignment)."""
    return [
        SessionTemplate(
            seq_no=item.seq_no,
            title=item.title,
            time_of_day=item.time_of_day,
            days_of_week=sorted(set(item.days_of_week)),
            exercises=[
                SessionTemplateExercise(
                    exercise_id=exercise.exercise_id,
                    sets=exercise.sets,
                    reps_per_set=exercise.reps_per_set,
                    order_in_session=exercise.order_in_session,
                )
                for exercise in item.exercises
            ],
        )
        for item in payload.templates
    ]


def assign_program(
    db: DbSession,
    patient: User,
    payload: ProgramAssignIn,
    author: User | None,
) -> ProgramAssignment:
    """Создаёт новую версию назначения и генерирует (или принимает) план."""
    for item in payload.templates:
        _check_days(item.days_of_week)

    previous = active_assignment(db, patient.id)
    if previous is not None:
        action = payload.future_action or "replace"
        if action == "replace":
            previous.ended_at = payload.starts_on - timedelta(days=1)
        elif action == "keep_until_period_end":
            previous.ended_at = previous.starts_on + timedelta(days=7 * previous.period_weeks - 1)

    assignment = ProgramAssignment(
        patient_id=patient.id,
        title=payload.title,
        period_weeks=payload.period_weeks,
        starts_on=payload.starts_on,
        created_by_id=author.id if author is not None else None,
        settings=payload.settings.model_dump(mode="json") if payload.settings else None,
    )
    db.add(assignment)
    db.flush()

    templates = _templates_from_payload(payload)
    for template in templates:
        template.assignment_id = assignment.id
        db.add(template)
    db.flush()

    if payload.planned_sessions:
        for item in payload.planned_sessions:
            db.add(
                PlannedSession(
                    assignment_id=assignment.id,
                    patient_id=patient.id,
                    date=item.date,
                    order_in_day=item.order_in_day,
                    time_of_day=item.time_of_day,
                    seq_no=item.seq_no,
                    note=item.note,
                    exercises=[
                        PlannedSessionExercise(
                            exercise_id=exercise.exercise_id,
                            sets=exercise.sets,
                            reps_per_set=exercise.reps_per_set,
                            order_in_session=exercise.order_in_session,
                        )
                        for exercise in item.exercises
                    ],
                )
            )
    else:
        for planned in generate_plan(assignment, templates, next_seq_no(db, patient.id)):
            db.add(planned)

    patient.program_assigned_at = assignment.starts_on
    db.commit()
    db.refresh(assignment)
    return assignment


def program_detail(db: DbSession, patient_id: uuid.UUID) -> ProgramDetailOut | None:
    """Текущее назначение с шаблонами, планом и историей версий."""
    assignment = active_assignment(db, patient_id)
    if assignment is None:
        return None
    return ProgramDetailOut(
        assignment=_assignment_out(assignment),
        templates=[_template_out(row) for row in assignment.templates],
        planned_sessions=[
            _planned_out(row)
            for row in sorted(
                assignment.planned_sessions, key=lambda item: (item.date, item.order_in_day)
            )
        ],
        history=[_assignment_out(row) for row in assignment_history(db, patient_id)],
    )


def _assignment_out(row: ProgramAssignment) -> ProgramAssignmentOut:
    return ProgramAssignmentOut(
        id=row.id,
        title=row.title,
        period_weeks=row.period_weeks,
        starts_on=row.starts_on,
        ended_at=row.ended_at,
        created_at=row.created_at.date() if row.created_at else None,
        installed_at=row.installed_at,
        settings=row.settings,
    )


def _template_out(row: SessionTemplate) -> SessionTemplateOut:
    return SessionTemplateOut(
        id=row.id,
        seq_no=row.seq_no,
        title=row.title,
        time_of_day=row.time_of_day,
        days_of_week=list(row.days_of_week or []),
        exercises=[
            SessionTemplateExerciseOut(
                exercise_id=item.exercise_id,
                sets=item.sets,
                reps_per_set=item.reps_per_set,
                order_in_session=item.order_in_session,
            )
            for item in row.exercises
        ],
    )


def _planned_out(row: PlannedSession) -> PlannedSessionOut:
    return PlannedSessionOut(
        id=row.id,
        date=row.date,
        order_in_day=row.order_in_day,
        time_of_day=row.time_of_day,
        seq_no=row.seq_no,
        note=row.note,
        exercises=[
            PlannedSessionExerciseOut(
                exercise_id=item.exercise_id,
                sets=item.sets,
                reps_per_set=item.reps_per_set,
                order_in_session=item.order_in_session,
            )
            for item in row.exercises
        ],
    )



# ======================================================================
# Модуль: app/services/rehab_program.py
# ======================================================================

"""Пилотная программа реабилитации после инсульта."""

from collections import defaultdict
from datetime import date, datetime, time, timedelta
from math import ceil
from uuid import UUID

from sqlalchemy.orm import Session as DbSession

from app.models.planning import PlannedSession, ProgramAssignment
from app.models.session import Session as SessionModel
from app.models.user import User
from app.rehab_program import SLOTS, STROKE_PROGRAM_TITLE, default_settings
from app.schemas.patient import ProgramStatus
from app.schemas.planning import (
    PilotAssignProgramIn,
    PilotSessionOut,
    PlannedSessionExerciseIn,
    PlannedSessionIn,
    ProgramAssignIn,
    RehabProgramSettingsIn,
    SessionTemplateExerciseIn,
    SessionTemplateIn,
)
from app.services.planning import active_assignment, assign_program, next_seq_no

_SLOTS = SLOTS


def _default_settings() -> RehabProgramSettingsIn:
    return RehabProgramSettingsIn.model_validate(default_settings())


def build_assign_payload(
    payload: PilotAssignProgramIn,
    start_seq: int,
) -> ProgramAssignIn:
    settings = payload.settings or _default_settings()
    active_slots = [
        (slot, time_of_day, title)
        for slot, time_of_day, title in _SLOTS
        if settings.complexes[slot].enabled
    ]
    exercises_by_slot = {
        slot: [
            SessionTemplateExerciseIn(
                exercise_id=item.exercise_id,
                sets=item.sets,
                reps_per_set=item.reps,
                order_in_session=index,
            )
            for index, item in enumerate(settings.complexes[slot].exercises, start=1)
        ]
        for slot, _, _ in active_slots
    }
    planned_by_slot = {
        slot: [PlannedSessionExerciseIn.model_validate(item.model_dump()) for item in exercises]
        for slot, exercises in exercises_by_slot.items()
    }
    templates = [
        SessionTemplateIn(
            seq_no=seq_no,
            title=f"{title} комплекс",
            time_of_day=time.fromisoformat(time_of_day),
            days_of_week=[1, 2, 3, 4, 5, 6, 7],
            exercises=exercises_by_slot[slot],
        )
        for seq_no, (slot, time_of_day, title) in enumerate(active_slots, start=1)
    ]
    planned: list[PlannedSessionIn] = []
    for offset in range(settings.duration_days):
        planned_date = payload.start_date + timedelta(days=offset)
        for order_in_day, (slot, time_of_day, _) in enumerate(active_slots, start=1):
            planned.append(
                PlannedSessionIn(
                    date=planned_date,
                    order_in_day=order_in_day,
                    time_of_day=time.fromisoformat(time_of_day),
                    seq_no=start_seq + offset * len(active_slots) + order_in_day - 1,
                    exercises=planned_by_slot[slot],
                )
            )
    return ProgramAssignIn(
        title=STROKE_PROGRAM_TITLE,
        period_weeks=max(1, ceil(settings.duration_days / 7)),
        starts_on=payload.start_date,
        templates=templates,
        planned_sessions=planned,
        settings=settings,
        future_action="replace",
    )


def assign_stroke_program(
    db: DbSession,
    patient: User,
    payload: PilotAssignProgramIn,
    author: User | None,
):
    db.query(PlannedSession).filter(PlannedSession.patient_id == patient.id).delete(
        synchronize_session=False
    )
    db.flush()
    assign_payload = build_assign_payload(payload, next_seq_no(db, patient.id))
    return assign_program(db, patient, assign_payload, author)


def _slot(row: PlannedSession) -> str:
    hour = row.time_of_day.hour
    if hour < 11:
        return "morning"
    if hour < 16:
        return "day"
    return "evening"


_FACT_SLOTS = {"morning", "day", "evening"}


def _facts_by_day_exercise(
    sessions: list[SessionModel],
) -> dict[tuple[date, str | None, str], list[SessionModel]]:
    result: dict[tuple[date, str | None, str], list[SessionModel]] = defaultdict(list)
    for session in sessions:
        slot = (session.summary or {}).get("slot")
        if slot not in _FACT_SLOTS:
            slot = None
        result[(session.started_at.date(), slot, session.exercise_id)].append(session)
    return result


def _matched_facts(
    row: PlannedSession,
    facts: dict[tuple[date, str | None, str], list[SessionModel]],
) -> list[list[SessionModel]]:
    slot = _slot(row)
    matched = []
    for item in row.exercises:
        group = facts.get((row.date, slot, item.exercise_id))
        if not group:
            # Legacy-сессии до появления `summary.slot` подходят любому комплексу.
            group = facts.get((row.date, None, item.exercise_id), [])
        matched.append(group)
    return matched


def _vital(sessions: list[SessionModel], key: str) -> int | None:
    for session in sessions:
        value = (session.summary or {}).get(key)
        if isinstance(value, int):
            return value
    return None


def _session_out(
    row: PlannedSession,
    facts: dict[tuple[date, str | None, str], list[SessionModel]],
) -> PilotSessionOut:
    matched = _matched_facts(row, facts)
    completed = bool(matched) and all(matched)
    sessions = [session for group in matched for session in group]
    duration_ms = sum(session.summary.get("duration_ms", 0) for session in sessions)
    return PilotSessionOut(
        id=str(row.id),
        date=row.date,
        slot=_slot(row),
        status="COMPLETED" if completed else "PENDING",
        duration_seconds=int(duration_ms / 1000) if completed else None,
        systolic=_vital(sessions, "systolic") if completed else None,
        diastolic=_vital(sessions, "diastolic") if completed else None,
        pulse=_vital(sessions, "pulse") if completed else None,
        reps_done=(
            sum(session.summary.get("total_reps", 0) for session in sessions) if completed else None
        ),
        reps_plan=sum(item.sets * item.reps_per_set for item in row.exercises),
    )


def pilot_sessions(
    db: DbSession,
    patient_id: UUID,
    from_date: date,
    to_date: date,
) -> list[PilotSessionOut]:
    assignment = active_assignment(db, patient_id)
    if assignment is None:
        return []
    facts_rows = (
        db.query(SessionModel)
        .filter(
            SessionModel.patient_id == patient_id,
            SessionModel.started_at >= datetime.combine(from_date, time.min),
            SessionModel.started_at <= datetime.combine(to_date, time.max),
        )
        .all()
    )
    facts = _facts_by_day_exercise(facts_rows)
    planned = [row for row in assignment.planned_sessions if from_date <= row.date <= to_date]
    planned.sort(key=lambda row: (row.date, row.order_in_day))
    return [_session_out(row, facts) for row in planned]


def enabled_complex_count(assignment: ProgramAssignment) -> int:
    settings = RehabProgramSettingsIn.model_validate(assignment.settings or default_settings())
    return sum(1 for item in settings.complexes.values() if item.enabled)


def program_end_date(
    assignment: ProgramAssignment,
    today: date | None = None,
) -> date:
    """Последний день программы (или сегодня, если программа ещё идёт)."""
    settings = RehabProgramSettingsIn.model_validate(assignment.settings or default_settings())
    end = assignment.starts_on + timedelta(days=max(1, settings.duration_days) - 1)
    if today is not None and end > today:
        return today
    return end


def completed_complexes_by_day(
    assignment: ProgramAssignment,
    sessions: list[SessionModel],
    to_date: date | None = None,
) -> dict[date, set[str]]:
    """Дни, в которые закрыт хотя бы один комплекс, и их комплексы."""
    facts = _facts_by_day_exercise(sessions)
    result: dict[date, set[str]] = defaultdict(set)
    for row in assignment.planned_sessions:
        if to_date is not None and row.date > to_date:
            continue
        matched = _matched_facts(row, facts)
        if matched and all(matched):
            result[row.date].add(_slot(row))
    return result


def completed_complexes_today(
    assignment: ProgramAssignment,
    sessions: list[SessionModel],
    today: date | None = None,
) -> int:
    today = today or date.today()
    done_slots = completed_complexes_by_day(assignment, sessions, today).get(today, set())
    return min(len(done_slots), enabled_complex_count(assignment))


def streak_stats(
    assignment: ProgramAssignment,
    sessions: list[SessionModel],
    today: date | None = None,
) -> tuple[int, int]:
    """`(strike, miss)`: серия дней с выполнением и число пропущенных дней.

    Текущий день ещё не считается пропуском: `miss` увеличивается на
    следующий день. Выполнение комплекса сегодня обнуляет `miss` и увеличивает
    `strike` на 1.
    """
    today = today or date.today()
    end = program_end_date(assignment, today)
    if end < assignment.starts_on:
        return 0, 0
    done_by_day = completed_complexes_by_day(assignment, sessions, end)

    strike = 0
    miss = 0
    day = assignment.starts_on
    while day < end:
        if done_by_day.get(day):
            strike += 1
            miss = 0
        else:
            strike = 0
            miss += 1
        day += timedelta(days=1)

    if done_by_day.get(end):
        strike += 1
        miss = 0
    return strike, miss


def program_status(
    assignment: ProgramAssignment | None,
    sessions: list[SessionModel],
    today: date | None = None,
) -> ProgramStatus | None:
    """Статус программы в списке пациентов."""
    if assignment is None:
        return None
    today = today or date.today()
    settings = RehabProgramSettingsIn.model_validate(assignment.settings or default_settings())
    last_day = assignment.starts_on + timedelta(days=max(1, settings.duration_days) - 1)
    if today > last_day:
        return "Выполнена"
    if completed_complexes_by_day(assignment, sessions, today):
        return "В процессе"
    if assignment.installed_at is not None:
        return "Установлена"
    return "Назначена"



# ======================================================================
# Модуль: app/services/sessions.py
# ======================================================================

"""Сохранение сессий: общая реализация для публичного и пациентского API."""

from fastapi import HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session as DbSession

from app.models.session import Session as SessionModel
from app.schemas.session import ClientSessionCreate, SessionDetailOut


def save_session(
    db: DbSession,
    patient_id,
    payload: ClientSessionCreate,
) -> SessionDetailOut | JSONResponse:
    """Идемпотентная загрузка: 201 — создана, 200 — обновлена тем же id."""
    session = db.get(SessionModel, payload.id)
    is_new = session is None
    if session is None:
        session = SessionModel(id=payload.id, patient_id=patient_id)
        db.add(session)
    elif session.patient_id != patient_id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Сессия принадлежит другому пациенту",
        )

    session.exercise_id = payload.exercise_id
    session.started_at = payload.started_at
    session.device = payload.device
    session.summary = payload.summary.model_dump()
    session.reps = [rep.model_dump() for rep in payload.reps]
    session.technique_events = [event.model_dump() for event in payload.technique_events]
    db.commit()
    db.refresh(session)

    detail = SessionDetailOut.model_validate(session)
    if is_new:
        return detail
    return JSONResponse(status_code=status.HTTP_200_OK, content=detail.model_dump(mode="json"))



# ======================================================================
# Модуль: scripts/seed_demo.py
# ======================================================================

#!/usr/bin/env python3
"""Аккаунт врача в БД: `admin`.

Запуск (из server/, БД с применёнными миграциями):
    ./venv/bin/python scripts/seed_demo.py
Повторный запуск идемпотентен (upsert по логину). Функция `seed(db)` работает
с любой сессией SQLAlchemy (её используют тесты).
"""

import sys
from pathlib import Path

from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session as DbSession

REPO = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(REPO / "server"))

from app.core.security import hash_password  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.models.user import User  # noqa: E402

ADMIN = {
    "login": "admin",
    "password": "admin",
    "role": "doctor",
    "full_name": "Администратор",
}
def upsert_account(db: DbSession, account: dict) -> User:
    """Создаёт или обновляет аккаунт по логину."""
    user = db.query(User).filter_by(login=account["login"]).one_or_none()
    if user is None:
        user = User(login=account["login"], role=account["role"])
        db.add(user)
    user.full_name = account["full_name"]
    user.password_hash = hash_password(account["password"])
    return user


def seed(db: DbSession) -> list[User]:
    """Создаёт/обновляет аккаунт `ADMIN` (upsert по логину)."""
    users = [upsert_account(db, ADMIN)]
    db.commit()
    return users


def main() -> int:
    try:
        with SessionLocal() as db:
            seed(db)
    except ProgrammingError:
        print("В БД нет таблиц — сначала примените миграции:")
        print("  ./venv/bin/alembic upgrade head")
        return 1

    print(f"Аккаунт: {ADMIN['login']} / {ADMIN['password']} ({ADMIN['role']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())

