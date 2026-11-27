"""Пациентский контур: вход и чтение своих новых данных."""

import uuid
from datetime import date, datetime

import pytest

from app.rehab_program import default_settings
from scripts.seed_demo import ADMIN, seed


@pytest.fixture()
def seeded(db):
    """Аккаунты сида."""
    return seed(db)


def test_patient_login_returns_patient_id(client, seeded, patient_user, patient_credentials) -> None:
    response = client.post("/api/v1/auth/login", json=patient_credentials)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["role"] == "patient"
    assert body["patient_id"] == str(patient_user.id)

    doctor = client.post(
        "/api/v1/auth/login",
        json={"login": ADMIN["login"], "password": ADMIN["password"]},
    )
    assert doctor.status_code == 200
    assert doctor.json()["role"] == "doctor"
    assert doctor.json()["patient_id"] is None


def test_patient_overview_returns_own_data(client, seeded, patient_user, patient_headers) -> None:
    response = client.get("/api/v1/patient/overview", headers=patient_headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["patient"]["id"] == str(patient_user.id)
    assert body["patient"]["full_name"] == "Иванова Анна Сергеевна"


def test_patient_overview_requires_patient_role(client, seeded, doctor_headers) -> None:
    response = client.get("/api/v1/patient/overview", headers=doctor_headers)
    assert response.status_code == 403
    assert response.json()["detail"] == "Требуется роль пациента"


def test_patient_overview_requires_token(client) -> None:
    response = client.get("/api/v1/patient/overview")
    assert response.status_code == 401


def test_patient_can_change_password(client, patient_credentials, patient_headers) -> None:
    response = client.post(
        "/api/v1/patient/change-password",
        headers=patient_headers,
        json={
            "current_password": patient_credentials["password"],
            "new_password": "new-patient-pass",
        },
    )
    assert response.status_code == 204, response.text

    assert client.post("/api/v1/auth/login", json=patient_credentials).status_code == 401
    assert client.post(
        "/api/v1/auth/login",
        json={**patient_credentials, "password": "new-patient-pass"},
    ).status_code == 200


def test_patient_change_password_checks_current(client, patient_headers) -> None:
    response = client.post(
        "/api/v1/patient/change-password",
        headers=patient_headers,
        json={"current_password": "wrong-pass", "new_password": "new-patient-pass"},
    )
    assert response.status_code == 400
    assert response.json()["detail"] == "Неверный текущий пароль"


def _assign_program(client, patient_id, doctor_headers) -> None:
    settings = default_settings()
    settings["duration_days"] = 2
    settings["complexes"]["day"]["enabled"] = False
    settings["complexes"]["evening"]["enabled"] = False
    response = client.post(
        f"/api/v1/doctor/patients/{patient_id}/assign-program",
        headers=doctor_headers,
        json={"start_date": date.today().isoformat(), "settings": settings},
    )
    assert response.status_code == 204, response.text


def test_patient_can_mark_assigned_program_installed(
    client, seeded, patient_user, patient_headers, doctor_headers
) -> None:
    _assign_program(client, patient_user.id, doctor_headers)
    overview = client.get("/api/v1/patient/overview", headers=patient_headers)
    assignment_id = overview.json()["program"]["assignment"]["id"]

    response = client.post(
        "/api/v1/patient/program/install",
        headers=patient_headers,
        json={"assignment_id": assignment_id},
    )
    assert response.status_code == 200, response.text
    assert response.json()["assignment_id"] == assignment_id
    assert response.json()["installed_at"]

    overview = client.get("/api/v1/patient/overview", headers=patient_headers)
    assert overview.json()["program"]["assignment"]["installed_at"]

    patients = client.get("/api/v1/doctor/patients", headers=doctor_headers)
    row = next(item for item in patients.json() if item["patient"]["id"] == str(patient_user.id))
    assert row["program_status"] == "Установлена"


def test_patient_can_save_session_with_complex_time(client, seeded, patient_headers) -> None:
    session_id = str(uuid.uuid4())
    response = client.post(
        "/api/v1/patient/sessions",
        headers=patient_headers,
        json={
            "id": session_id,
            "exercise_id": "ex1",
            "started_at": datetime.now().isoformat(),
            "device": "android",
            "summary": {
                "exercise_id": "ex1",
                "total_reps": 10,
                "correct_reps": 10,
                "correct_ratio": 1.0,
                "rom": {},
                "technique_counts": {},
                "tracking_lost_count": 0,
                "tracked_ratio": 1.0,
                "duration_ms": 65_000,
                "summary_state": "completed",
                "slot": "morning",
            },
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["summary"]["duration_ms"] == 65_000
    assert response.json()["summary"]["slot"] == "morning"

    overview = client.get("/api/v1/patient/overview", headers=patient_headers)
    assert any(item["id"] == session_id for item in overview.json()["sessions"])


def test_patient_cannot_save_session_for_another_patient(
    client, seeded, patient_headers, doctor_headers
) -> None:
    session_id = str(uuid.uuid4())
    created = client.post(
        "/api/v1/doctor/patients",
        headers=doctor_headers,
        json={"login": "anotherp", "password": "other-password"},
    )
    assert created.status_code == 201, created.text
    patient_id = created.json()["id"]
    response = client.post(
        "/api/v1/sessions",
        headers=doctor_headers,
        json={
            "id": session_id,
            "patient_id": str(patient_id),
            "exercise_id": "ex1",
            "started_at": datetime.now().isoformat(),
            "device": "android",
            "summary": {
                "exercise_id": "ex1",
                "total_reps": 10,
                "correct_reps": 10,
                "correct_ratio": 1.0,
                "rom": {},
                "technique_counts": {},
                "tracking_lost_count": 0,
                "tracked_ratio": 1.0,
                "duration_ms": 1000,
                "summary_state": "completed",
                "slot": "morning",
            },
        },
    )
    assert response.status_code == 404, response.text

    duplicate = client.post(
        "/api/v1/patient/sessions",
        headers=patient_headers,
        json={
            "id": session_id,
            "exercise_id": "ex1",
            "started_at": datetime.now().isoformat(),
            "device": "android",
            "summary": {
                "exercise_id": "ex1",
                "total_reps": 10,
                "correct_reps": 10,
                "correct_ratio": 1.0,
                "rom": {},
                "technique_counts": {},
                "tracking_lost_count": 0,
                "tracked_ratio": 1.0,
                "duration_ms": 1000,
                "summary_state": "completed",
                "slot": "morning",
            },
        },
    )
    assert duplicate.status_code == 409
