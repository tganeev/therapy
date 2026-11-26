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
