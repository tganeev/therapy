"""Схемы авторизации (docs/web-api-contract.md, раздел «Авторизация»)."""

import uuid
from typing import Literal

from pydantic import BaseModel


class LoginRequest(BaseModel):
    """Учётные данные для входа (врач или пациент)."""

    email: str
    password: str


class TokenResponse(BaseModel):
    """Ответ на успешный вход: токен доступа и данные пользователя."""

    access_token: str
    token_type: Literal["bearer"] = "bearer"
    role: Literal["doctor", "patient"]
    full_name: str
    # Для роли `patient` — id пациента; у врача null.
    patient_id: uuid.UUID | None = None
