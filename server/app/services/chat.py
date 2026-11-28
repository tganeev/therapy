import uuid
from datetime import datetime

from sqlalchemy.orm import Session as DbSession

from app.models.chat import ChatMessage
from app.models.user import User
from app.schemas.chat import ChatMessageCreateIn, ChatMessageOut, ChatThreadOut


def message_out(message: ChatMessage) -> ChatMessageOut:
    return ChatMessageOut(
        id=message.id,
        patient_id=message.patient_id,
        sender_id=message.sender_id,
        sender_role=message.sender.role,
        body=message.body,
        created_at=message.created_at,
    )


def list_messages(db: DbSession, patient_id: uuid.UUID) -> list[ChatMessageOut]:
    rows = (
        db.query(ChatMessage)
        .filter(ChatMessage.patient_id == patient_id)
        .order_by(ChatMessage.created_at, ChatMessage.id)
        .all()
    )
    return [message_out(row) for row in rows]


def create_message(
    db: DbSession,
    patient_id: uuid.UUID,
    sender_id: uuid.UUID,
    payload: ChatMessageCreateIn,
) -> ChatMessageOut:
    message = ChatMessage(patient_id=patient_id, sender_id=sender_id, body=payload.body)
    db.add(message)
    db.commit()
    db.refresh(message)
    return message_out(message)


def chat_threads(db: DbSession) -> list[ChatThreadOut]:
    patients = db.query(User).filter(User.role == "patient").order_by(User.full_name).all()
    messages = db.query(ChatMessage).order_by(ChatMessage.created_at.desc()).all()

    latest: dict[uuid.UUID, ChatMessageOut] = {}
    for message in messages:
        latest.setdefault(message.patient_id, message_out(message))

    threads = [
        ChatThreadOut(
            patient_id=patient.id,
            patient_name=patient.full_name,
            login=patient.login,
            last_message=latest.get(patient.id),
        )
        for patient in patients
    ]
    return sorted(
        threads,
        key=lambda thread: (
            thread.last_message.created_at if thread.last_message else datetime.min,
            thread.patient_name,
        ),
        reverse=True,
    )
