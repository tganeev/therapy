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
# Нужен для «холостой» проверки при несуществующем e-mail: время ответа не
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
