"""Пациентский контур: вход и чтение своих данных."""

import pytest

from scripts.seed_demo import DEMO_PASSWORD, seed


@pytest.fixture()
def seeded(db):
    """Демо-данные: доктор, 5 пациентов, 29 сессий."""
    return seed(db)


def patient_headers(client, email: str = "anna@demo.local") -> tuple[str, dict[str, str]]:
    response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": DEMO_PASSWORD},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["role"] == "patient"
    return body["patient_id"], {"Authorization": f"Bearer {body['access_token']}"}


def test_patient_login_returns_patient_id(client, seeded) -> None:
    patient_id, _ = patient_headers(client)
    assert patient_id

    doctor = client.post(
        "/api/v1/auth/login",
        json={"email": "demo@lfk.local", "password": DEMO_PASSWORD},
    )
    assert doctor.status_code == 200
    assert doctor.json()["role"] == "doctor"
    assert doctor.json()["patient_id"] is None


def test_patient_overview_returns_own_data(client, seeded) -> None:
    patient_id, headers = patient_headers(client, "maria@demo.local")
    response = client.get("/api/v1/patient/overview", headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["patient"]["id"] == patient_id
    assert body["patient"]["program"] is not None
    assert len(body["sessions"]) > 0
    assert all(row["patient_id"] == patient_id for row in body["sessions"])


def test_patient_overview_requires_patient_role(client, seeded, doctor_headers) -> None:
    response = client.get("/api/v1/patient/overview", headers=doctor_headers)
    assert response.status_code == 403
    assert response.json()["detail"] == "Требуется роль пациента"


def test_patient_overview_requires_token(client) -> None:
    response = client.get("/api/v1/patient/overview")
    assert response.status_code == 401
