"""Тесты пилотной программы реабилитации после инсульта."""

import copy
import uuid
from datetime import date, datetime, time

import pytest
from fastapi import status

from app.core.security import hash_password
from app.models.session import Session as SessionModel
from app.models.user import User
from app.rehab_program import EXERCISES, default_settings
from app.schemas.planning import PilotAssignProgramIn
from app.services.rehab_program import build_assign_payload

PATIENT_ID = uuid.UUID("4a1b2c3d-0000-4000-8000-000000000002")


@pytest.fixture()
def rehab_patient(db) -> User:
    user = User(
        id=PATIENT_ID,
        login="rehabdemo",
        password_hash=hash_password("x"),
        full_name="Иванова Анна Сергеевна",
        role="patient",
    )
    db.add(user)
    db.commit()
    return user


def assign_payload(duration_days: int = 120) -> dict:
    settings = copy.deepcopy(default_settings())
    settings["duration_days"] = duration_days
    if duration_days == 2:
        for item in settings["exercises"]:
            item["sets"] = 3
            item["reps"] = 4
            item["difficulty"] = "HARD"
            item["use_custom_thresholds"] = True
    return {
        "start_date": "2026-11-26",
        "settings": settings,
    }


def test_build_assign_payload_accepts_maximum_settings() -> None:
    settings = copy.deepcopy(default_settings())
    settings["duration_days"] = 2
    for item in settings["exercises"]:
        item["sets"] = 20
        item["reps"] = 50
        item["rest_seconds"] = 0
        item["difficulty"] = "HARD"
    payload = PilotAssignProgramIn(start_date=date(2026, 1, 1), settings=settings)

    assign = build_assign_payload(payload, 1)

    assert len(assign.planned_sessions) == 4
    assert sum(len(item.exercises) for item in assign.planned_sessions) == 24
    assert assign.planned_sessions[0].exercises[0].sets == 20


def test_assign_program_creates_daily_complexes(client, db, doctor_headers, rehab_patient) -> None:
    response = client.post(
        f"/api/v1/doctor/patients/{rehab_patient.id}/assign-program",
        headers=doctor_headers,
        json=assign_payload(duration_days=2),
    )
    assert response.status_code == status.HTTP_204_NO_CONTENT

    program = client.get(
        f"/api/v1/doctor/patients/{rehab_patient.id}/program",
        headers=doctor_headers,
    )
    assert program.status_code == 200
    body = program.json()
    assert body["assignment"]["title"] == "Реабилитация после инсульта"
    assert body["assignment"]["period_weeks"] == 1
    assert len(body["planned_sessions"]) == 4
    assert body["assignment"]["settings"]["duration_days"] == 2
    assert body["assignment"]["settings"]["exercises"][0]["difficulty"] == "HARD"

    sessions = client.get(
        f"/api/v1/doctor/patients/{rehab_patient.id}/sessions",
        headers=doctor_headers,
        params={"from": "2026-11-26", "to": "2026-11-27"},
    )
    assert sessions.status_code == 200
    rows = sessions.json()
    assert [row["slot"] for row in rows] == ["morning", "evening", "morning", "evening"]
    assert all(row["status"] == "PENDING" for row in rows)
    assert all(row["reps_plan"] == 72 for row in rows)
    assert all(row["reps_done"] is None for row in rows)


def test_pilot_today_completed_counts_completed_complexes(
    client, db, doctor_headers, rehab_patient
) -> None:
    client.post(
        f"/api/v1/doctor/patients/{rehab_patient.id}/assign-program",
        headers=doctor_headers,
        json=assign_payload(duration_days=1),
    )
    today = date.today()
    facts = [
        SessionModel(
            id=str(uuid.uuid4()),
            patient_id=rehab_patient.id,
            exercise_id=exercise_id,
            started_at=datetime.combine(today, time(10, 0)),
            device="android",
            summary={
                "exercise_id": exercise_id,
                "total_reps": 5,
                "correct_reps": 5,
                "correct_ratio": 1.0,
                "rom": {},
                "technique_counts": {},
                "tracking_lost_count": 0,
                "tracked_ratio": 1.0,
                "duration_ms": 10000,
                "summary_state": "completed",
            },
            reps=[],
            technique_events=[],
        )
        for exercise_id, _ in EXERCISES
    ]
    db.add_all(facts)
    db.commit()

    sessions = client.get(
        f"/api/v1/doctor/patients/{rehab_patient.id}/sessions",
        headers=doctor_headers,
        params={"from": today.isoformat(), "to": today.isoformat()},
    )
    assert sessions.status_code == 200
    assert all(row["status"] == "COMPLETED" for row in sessions.json())
    assert all(row["duration_seconds"] == 60 for row in sessions.json())

    patients = client.get("/api/v1/doctor/patients", headers=doctor_headers)
    row = next(item for item in patients.json() if item["patient"]["id"] == str(rehab_patient.id))
    assert row["today_completed"] == 2
    assert row["patient"]["login"] == "rehabdemo"


def test_assign_program_rejects_wrong_exercises(client, doctor_headers, rehab_patient) -> None:
    payload = assign_payload(duration_days=1)
    payload["settings"]["exercises"][0]["exercise_id"] = "ex7"
    response = client.post(
        f"/api/v1/doctor/patients/{rehab_patient.id}/assign-program",
        headers=doctor_headers,
        json=payload,
    )
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
