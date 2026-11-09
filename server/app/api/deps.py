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
