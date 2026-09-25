"""Интеграционные тесты API сессий (реальная PostgreSQL, БД lfk_test)."""

import uuid

import pytest

from app.models.user import User

PATIENT_ID = uuid.UUID("8f2b6c1e-6a4d-4f3b-9c7e-1a2b3c4d5e6f")


def session_payload(session_id: str, patient_id: uuid.UUID = PATIENT_ID) -> dict:
    """Тело POST /api/v1/sessions (форма — как в docs/web-api-contract.md)."""
    return {
        "id": session_id,
        "patient_id": str(patient_id),
        "exercise_id": "squat",
        "started_at": "2026-09-23T17:00:00",
        "device": "android",
        "summary": {
            "exercise_id": "squat",
            "total_reps": 2,
            "correct_reps": 1,
            "correct_ratio": 0.5,
            "rom": {"knee_angle_min": [40.7, 55.6]},
            "technique_counts": {"torso": 1},
            "tracking_lost_count": 0,
            "tracked_ratio": 1.0,
            "duration_ms": 32000,
            "summary_state": "completed",
        },
        "reps": [
            {
                "rep": 1,
                "t_start_ms": 2000,
                "t_end_ms": 4200,
                "correct": True,
                "metrics": {"knee_angle_min": 40.7, "knee_angle_max": 158.9},
                "errors": [],
            },
            {
                "rep": 2,
                "t_start_ms": 6000,
                "t_end_ms": 9000,
                "correct": False,
                "metrics": {"knee_angle_min": 55.6, "knee_angle_max": 150.1},
                "errors": ["torso"],
            },
        ],
        "technique_events": [
            {
                "rule": "torso_tilt",
                "prompt_key": "torso",
                "severity": "warning",
                "t_ms": 23000,
            }
        ],
    }


@pytest.fixture()
def patient(db) -> User:
    """Пациент, к которому привязываются сессии."""
    user = User(
        id=PATIENT_ID,
        email="anna@demo.local",
        password_hash="not-a-real-hash",
        full_name="Иванова Анна Сергеевна",
        role="patient",
        birth_year=1992,
    )
    db.add(user)
    db.commit()
    return user


def test_create_session_created(client, patient) -> None:
    session_id = str(uuid.uuid4())
    response = client.post("/api/v1/sessions", json=session_payload(session_id))
    assert response.status_code == 201
    body = response.json()
    assert body["id"] == session_id
    assert body["patient_id"] == str(PATIENT_ID)
    assert body["summary"]["total_reps"] == 2
    assert [rep["rep"] for rep in body["reps"]] == [1, 2]


def test_create_session_is_idempotent(client, patient, doctor_headers) -> None:
    session_id = str(uuid.uuid4())
    payload = session_payload(session_id)
    assert client.post("/api/v1/sessions", json=payload).status_code == 201

    payload["summary"]["total_reps"] = 3
    payload["reps"] = payload["reps"][:1]
    response = client.post("/api/v1/sessions", json=payload)
    assert response.status_code == 200
    assert response.json()["summary"]["total_reps"] == 3

    detail = client.get(f"/api/v1/doctor/sessions/{session_id}", headers=doctor_headers)
    assert detail.status_code == 200
    body = detail.json()
    assert body["summary"]["total_reps"] == 3
    assert len(body["reps"]) == 1


def test_create_session_unknown_patient(client, db) -> None:
    response = client.post(
        "/api/v1/sessions",
        json=session_payload(str(uuid.uuid4()), uuid.uuid4()),
    )
    assert response.status_code == 404
    assert response.json()["detail"] == "Пациент не найден"


def test_create_session_invalid_summary(client, patient) -> None:
    payload = session_payload(str(uuid.uuid4()))
    del payload["summary"]["duration_ms"]
    response = client.post("/api/v1/sessions", json=payload)
    assert response.status_code == 422


def test_get_session_detail(client, patient, doctor_headers) -> None:
    session_id = str(uuid.uuid4())
    client.post("/api/v1/sessions", json=session_payload(session_id))

    response = client.get(f"/api/v1/doctor/sessions/{session_id}", headers=doctor_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["started_at"] == "2026-09-23T17:00:00"
    assert body["reps"][1]["errors"] == ["torso"]
    assert body["technique_events"][0]["prompt_key"] == "torso"
    assert body["summary"]["technique_counts"] == {"torso": 1}


def test_get_session_not_found(client, doctor_headers) -> None:
    response = client.get("/api/v1/doctor/sessions/does-not-exist", headers=doctor_headers)
    assert response.status_code == 404
    assert response.json()["detail"] == "Сессия не найдена"
