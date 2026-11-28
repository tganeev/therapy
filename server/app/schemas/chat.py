import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ChatMessageCreateIn(BaseModel):
    body: str = Field(min_length=1, max_length=4000)

    @field_validator("body")
    @classmethod
    def normalize_body(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Сообщение не может быть пустым")
        return normalized


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    patient_id: uuid.UUID
    sender_id: uuid.UUID
    sender_role: Literal["doctor", "patient"]
    body: str
    created_at: datetime


class ChatThreadOut(BaseModel):
    patient_id: uuid.UUID
    patient_name: str
    login: str
    last_message: ChatMessageOut | None
