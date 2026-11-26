"""Тесты авторизации: вход по JWT и защита doctor-эндпоинтов."""

import uuid
from datetime import UTC, datetime, timedelta

import jwt

from app.core.config import get_settings
from app.core.security import create_access_token

DOCTOR_ENDPOINTS = (
    "/api/v1/doctor/patients",
    "/api/v1/doctor/sessions/does-not-exist",
)


def test_login_ok(client, doctor_credentials) -> None:
    response = client.post("/api/v1/auth/login", json=doctor_credentials)
    assert response.status_code == 200
    body = response.json()
    assert body["access_token"]
    assert body["token_type"] == "bearer"
    assert body["role"] == "doctor"
    assert body["full_name"] == "Смирнова Ольга Ивановна"


def test_login_patient_role(client, patient_credentials) -> None:
    response = client.post("/api/v1/auth/login", json=patient_credentials)
    assert response.status_code == 200
    assert response.json()["role"] == "patient"


def test_login_login_ignores_case_and_spaces(client, doctor_credentials) -> None:
    payload = doctor_credentials | {"login": f"  {doctor_credentials['login'].upper()}  "}
    assert client.post("/api/v1/auth/login", json=payload).status_code == 200


def test_login_accepts_legacy_email_field(client, doctor_credentials) -> None:
    """Старые кэшированные сборки SPA ещё шлют `email` — вход должен работать."""
    payload = {
        "email": doctor_credentials["login"],
        "password": doctor_credentials["password"],
    }
    response = client.post("/api/v1/auth/login", json=payload)
    assert response.status_code == 200
    assert response.json()["role"] == "doctor"


def test_login_wrong_password(client, doctor_credentials) -> None:
    payload = doctor_credentials | {"password": "definitely-wrong"}
    response = client.post("/api/v1/auth/login", json=payload)
    assert response.status_code == 401
    assert response.json()["detail"] == "Неверный логин или пароль"


def test_login_unknown_login(client) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"login": "nobodyxx", "password": "whatever"},
    )
    assert response.status_code == 401
    assert response.json()["detail"] == "Неверный логин или пароль"


def test_doctor_endpoint_without_token(client, doctor) -> None:
    for path in DOCTOR_ENDPOINTS:
        assert client.get(path).status_code == 401


def test_doctor_endpoint_with_broken_token(client, doctor) -> None:
    headers = {"Authorization": "Bearer not-a-jwt"}
    assert client.get("/api/v1/doctor/patients", headers=headers).status_code == 401


def test_doctor_endpoint_with_expired_token(client, doctor) -> None:
    settings = get_settings()
    expired = jwt.encode(
        {
            "sub": str(doctor.id),
            "role": "doctor",
            "exp": datetime.now(UTC) - timedelta(minutes=1),
        },
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    response = client.get("/api/v1/doctor/patients", headers={"Authorization": f"Bearer {expired}"})
    assert response.status_code == 401


def test_doctor_endpoint_with_token_of_unknown_user(client, doctor) -> None:
    headers = {"Authorization": f"Bearer {create_access_token(str(uuid.uuid4()), 'doctor')}"}
    assert client.get("/api/v1/doctor/patients", headers=headers).status_code == 401


def test_doctor_endpoint_forbidden_for_patient(client, patient_headers) -> None:
    for path in DOCTOR_ENDPOINTS:
        response = client.get(path, headers=patient_headers)
        assert response.status_code == 403
        assert response.json()["detail"] == "Требуется роль врача"


def test_doctor_endpoints_allow_doctor(client, doctor_headers) -> None:
    for path in DOCTOR_ENDPOINTS:
        # 404 у сессии — тоже признак пройденной авторизации.
        assert client.get(path, headers=doctor_headers).status_code in {200, 404}
