"""Кабинет врача: вход по аккаунту сида и список пациентов.

Сид создаёт в БД вместо демо-аккаунтов только врача `admin` (пароль `admin`).
"""

import re
import uuid

import pytest
from gen_demo_data import build_demo

from scripts.seed_demo import ADMIN, seed


@pytest.fixture()
def seeded(db):
    """Аккаунты сида."""
    return seed(db)


@pytest.fixture()
def demo_headers(client, db, seeded) -> dict[str, str]:
    """Токен врача `admin` (сид создаёт его с паролём из `ADMIN`)."""
    response = client.post(
        "/api/v1/auth/login",
        json={"login": ADMIN["login"], "password": ADMIN["password"]},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_seed_creates_only_admin(seeded) -> None:
    """Вместо демо-аккаунтов остаётся только врач `admin`."""
    assert {user.login for user in seeded} == {ADMIN["login"]}


def test_doctor_login(client, seeded) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"login": ADMIN["login"], "password": ADMIN["password"]},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["role"] == "doctor"
    assert body["full_name"] == ADMIN["full_name"]
    assert body["patient_id"] is None


def test_patients_empty_after_seed(client, seeded, demo_headers) -> None:
    response = client.get("/api/v1/doctor/patients", headers=demo_headers)
    assert response.status_code == 200
    assert response.json() == []


def test_patient_unknown(client, demo_headers) -> None:
    response = client.get(f"/api/v1/doctor/patients/{uuid.uuid4()}", headers=demo_headers)
    assert response.status_code == 404
    assert response.json()["detail"] == "Пациент не найден"


def test_patient_invalid_id(client, demo_headers) -> None:
    response = client.get("/api/v1/doctor/patients/not-a-uuid", headers=demo_headers)
    assert response.status_code == 404
    assert response.json()["detail"] == "Пациент не найден"


def test_patients_requires_doctor_token(client, seeded) -> None:
    assert client.get("/api/v1/doctor/patients").status_code == 401


def test_suggest_login_returns_free_login(client, demo_headers) -> None:
    response = client.get("/api/v1/doctor/patients/suggest-login", headers=demo_headers)
    assert response.status_code == 200
    login = response.json()["login"]
    assert re.fullmatch(r"[a-z]{6,24}", login)


def test_suggest_login_requires_doctor(client, seeded) -> None:
    assert client.get("/api/v1/doctor/patients/suggest-login").status_code == 401


def test_create_patient(client, demo_headers) -> None:
    response = client.post(
        "/api/v1/doctor/patients",
        headers=demo_headers,
        json={"login": "kindlyfr", "password": "patient-pass"},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["login"] == "kindlyfr"
    assert body["role"] == "patient"
    assert body["initial_password"] == "patient-pass"
    assert uuid.UUID(body["id"])


def test_create_patient_generates_password_when_omitted(client, demo_headers) -> None:
    response = client.post(
        "/api/v1/doctor/patients",
        headers=demo_headers,
        json={"login": "gentlestep"},
    )
    assert response.status_code == 201, response.text
    assert len(response.json()["initial_password"]) == 12


def test_create_patient_normalizes_login(client, demo_headers) -> None:
    response = client.post(
        "/api/v1/doctor/patients",
        headers=demo_headers,
        json={"login": "  KINDlyFR ", "password": "patient-pass"},
    )
    assert response.status_code == 201
    assert response.json()["login"] == "kindlyfr"


def test_create_patient_validates_login_format(client, demo_headers) -> None:
    response = client.post(
        "/api/v1/doctor/patients",
        headers=demo_headers,
        json={"login": "not-a-login", "password": "patient-pass"},
    )
    assert response.status_code == 422


def test_create_patient_duplicate_login(client, demo_headers) -> None:
    payload = {"login": "kindlyfr", "password": "patient-pass"}
    assert client.post(
        "/api/v1/doctor/patients", headers=demo_headers, json=payload
    ).status_code == 201
    duplicate = client.post(
        "/api/v1/doctor/patients", headers=demo_headers, json=payload
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "Пользователь с таким логином уже существует"


def test_created_patient_can_login(client, demo_headers) -> None:
    created = client.post(
        "/api/v1/doctor/patients",
        headers=demo_headers,
        json={"login": "kindlyfr", "password": "patient-pass"},
    )
    assert created.status_code == 201
    response = client.post(
        "/api/v1/auth/login",
        json={"login": "kindlyfr", "password": "patient-pass"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["role"] == "patient"
    assert body["patient_id"] == created.json()["id"]


def test_reset_patient_password(client, demo_headers) -> None:
    created = client.post(
        "/api/v1/doctor/patients",
        headers=demo_headers,
        json={"login": "kindlyfr", "password": "old-password"},
    )
    patient_id = created.json()["id"]

    reset = client.post(
        f"/api/v1/doctor/patients/{patient_id}/reset-password",
        headers=demo_headers,
    )
    assert reset.status_code == 200, reset.text
    new_password = reset.json()["initial_password"]
    assert reset.json()["login"] == "kindlyfr"

    assert client.post(
        "/api/v1/auth/login",
        json={"login": "kindlyfr", "password": new_password},
    ).status_code == 200
    assert client.post(
        "/api/v1/auth/login",
        json={"login": "kindlyfr", "password": "old-password"},
    ).status_code == 401


def test_demo_dataset_is_not_empty() -> None:
    """Страховка: ожидания теста имеют смысл, если демо-набор не пуст."""
    demo = build_demo()
    assert demo["patients"] and demo["sessions"]
    assert len(demo["sessions"]) == 29
