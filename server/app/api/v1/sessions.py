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
