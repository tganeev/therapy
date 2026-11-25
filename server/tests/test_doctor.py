"""Кабинет врача: вход по аккаунту сида и список пациентов.

Сид создаёт в БД вместо демо-аккаунтов: врача `admin` (пароль `admin`)
и пациента `user` (пароль `user`).
"""

import uuid

import pytest
from gen_demo_data import build_demo

from scripts.seed_demo import ADMIN, USER, seed


@pytest.fixture()
def seeded(db):
    """Аккаунты сида."""
    return seed(db)


@pytest.fixture()
def demo_headers(client, db, seeded) -> dict[str, str]:
    """Токен врача `admin` (сид создаёт его с паролём из `ADMIN`)."""
    response = client.post(
        "/api/v1/auth/login",
        json={"email": ADMIN["email"], "password": ADMIN["password"]},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_seed_creates_only_admin_and_user(seeded) -> None:
    """Вместо старых демо-аккаунтов — врач `admin` и пациент `user`."""
    assert {user.email for user in seeded} == {ADMIN["email"], USER["email"]}


def test_doctor_login(client, seeded) -> None:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": ADMIN["email"], "password": ADMIN["password"]},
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


def test_demo_dataset_is_not_empty() -> None:
    """Страховка: ожидания теста имеют смысл, если демо-набор не пуст."""
    demo = build_demo()
    assert demo["patients"] and demo["sessions"]
    assert len(demo["sessions"]) == 29
