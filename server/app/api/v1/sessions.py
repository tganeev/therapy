"""Загрузка сессий клиентами и детальный просмотр (кабинет врача)."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session as DbSession

from app.api.deps import require_doctor
from app.db.session import get_db
from app.models.session import Session as SessionModel
from app.models.user import User
from app.schemas.session import SessionCreate, SessionDetailOut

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

    session = db.get(SessionModel, payload.id)
    is_new = session is None
    if session is None:
        session = SessionModel(id=payload.id, patient_id=payload.patient_id)
        db.add(session)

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
