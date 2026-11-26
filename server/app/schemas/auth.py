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
