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
