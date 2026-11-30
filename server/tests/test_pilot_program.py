"""Тесты пилотной программы реабилитации после инсульта."""

import copy
import uuid
from datetime import date, datetime, time, timedelta

import pytest
from fastapi import status
from pydantic import ValidationError

from app.core.security import hash_password
from app.models.session import Session as SessionModel
from app.models.user import User
from app.rehab_program import EXERCISES, default_settings
from app.schemas.planning import PilotAssignProgramIn
from app.services import planning as planning_service
from app.services.rehab_program import build_assign_payload, program_status, streak_stats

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


def assign_payload(
    duration_days: int = 120,
    enabled: tuple[str, ...] = ("morning", "day", "evening"),
) -> dict:
    settings = copy.deepcopy(default_settings())
    settings["duration_days"] = duration_days
    for slot, complex_settings in settings["complexes"].items():
        complex_settings["enabled"] = slot in enabled
        if duration_days == 2:
            for item in complex_settings["exercises"]:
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
    settings["complexes"]["day"]["enabled"] = False
    settings["complexes"]["evening"]["enabled"] = False
    for item in settings["complexes"]["morning"]["exercises"]:
        item["sets"] = 20
        item["reps"] = 50
        item["rest_seconds"] = 0
        item["difficulty"] = "HARD"
    payload = PilotAssignProgramIn(start_date=date(2026, 1, 1), settings=settings)

    assign = build_assign_payload(payload, 1)

    assert len(assign.planned_sessions) == 2
    assert sum(len(item.exercises) for item in assign.planned_sessions) == 14
    assert assign.planned_sessions[0].exercises[0].sets == 20


def test_build_assign_payload_keeps_measurement_last() -> None:
    settings = copy.deepcopy(default_settings())
    settings["duration_days"] = 2
    settings["complexes"]["day"]["enabled"] = False
    settings["complexes"]["evening"]["enabled"] = False
    settings["complexes"]["morning"]["exercises"] = [
        settings["complexes"]["morning"]["exercises"][6],
        settings["complexes"]["morning"]["exercises"][0],
    ]
    payload = PilotAssignProgramIn(start_date=date(2026, 1, 1), settings=settings)

    assign = build_assign_payload(payload, 1)

    assert [item.exercise_id for item in assign.templates[0].exercises] == ["ex1", "ex7"]
    assert [item.exercise_id for item in assign.planned_sessions[0].exercises] == ["ex1", "ex7"]
    assert [
        item.exercise_id for item in assign.settings.complexes["morning"].exercises
    ] == ["ex1", "ex7"]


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
    assert len(body["planned_sessions"]) == 6
    assert body["assignment"]["settings"]["duration_days"] == 2
    assert (
        body["assignment"]["settings"]["complexes"]["morning"]["exercises"][0]["difficulty"]
        == "HARD"
    )

    sessions = client.get(
        f"/api/v1/doctor/patients/{rehab_patient.id}/sessions",
        headers=doctor_headers,
        params={"from": "2026-11-26", "to": "2026-11-27"},
    )
    assert sessions.status_code == 200
    rows = sessions.json()
    assert [row["slot"] for row in rows] == [
        "morning",
        "day",
        "evening",
        "morning",
        "day",
        "evening",
    ]
    assert all(row["status"] == "PENDING" for row in rows)
    assert all(row["reps_plan"] == 84 for row in rows)
    assert all(row["reps_done"] is None for row in rows)


def test_assign_program_can_enable_only_evening(client, db, doctor_headers, rehab_patient) -> None:
    response = client.post(
        f"/api/v1/doctor/patients/{rehab_patient.id}/assign-program",
        headers=doctor_headers,
        json=assign_payload(duration_days=1, enabled=("evening",)),
    )
    assert response.status_code == status.HTTP_204_NO_CONTENT

    sessions = client.get(
        f"/api/v1/doctor/patients/{rehab_patient.id}/sessions",
        headers=doctor_headers,
        params={"from": "2026-11-26", "to": "2026-11-26"},
    )
    rows = sessions.json()
    assert [row["slot"] for row in rows] == ["evening"]

    patients = client.get("/api/v1/doctor/patients", headers=doctor_headers)
    row = next(item for item in patients.json() if item["patient"]["id"] == str(rehab_patient.id))
    assert row["today_total"] == 1
    assert row["today_completed"] == 0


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
                **(
                    {"systolic": 120, "diastolic": 80, "pulse": 72}
                    if exercise_id == "ex7"
                    else {}
                ),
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
    assert all(row["duration_seconds"] == 70 for row in sessions.json())
    assert all(
        row["systolic"] == 120 and row["diastolic"] == 80 and row["pulse"] == 72
        for row in sessions.json()
    )

    patients = client.get("/api/v1/doctor/patients", headers=doctor_headers)
    row = next(item for item in patients.json() if item["patient"]["id"] == str(rehab_patient.id))
    assert row["today_completed"] == 3
    assert row["today_total"] == 3
    assert row["patient"]["login"] == "rehabdemo"


def test_pilot_settings_accept_legacy_exercises() -> None:
    payload = PilotAssignProgramIn.model_validate(
        {
            "start_date": date(2026, 1, 1),
            "settings": {
                "duration_days": 10,
                "exercises": [{"exercise_id": "ex6", "sets": 3, "reps": 4}],
            },
        }
    )
    assert set(payload.settings.complexes) == {"morning", "day", "evening"}
    assert all(item.enabled for item in payload.settings.complexes.values())
    assert all(len(item.exercises) == 1 for item in payload.settings.complexes.values())


def test_pilot_settings_require_enabled_complex() -> None:
    settings = copy.deepcopy(default_settings())
    for complex_settings in settings["complexes"].values():
        complex_settings["enabled"] = False
    with pytest.raises(ValidationError):
        PilotAssignProgramIn(start_date=date(2026, 1, 1), settings=settings)


def test_assign_program_rejects_wrong_exercises(client, doctor_headers, rehab_patient) -> None:
    payload = assign_payload(duration_days=1)
    payload["settings"]["complexes"]["morning"]["exercises"][0]["exercise_id"] = "ex8"
    response = client.post(
        f"/api/v1/doctor/patients/{rehab_patient.id}/assign-program",
        headers=doctor_headers,
        json=payload,
    )
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


def test_assign_program_requires_one_enabled_complex(client, doctor_headers, rehab_patient) -> None:
    payload = assign_payload(duration_days=1, enabled=())
    response = client.post(
        f"/api/v1/doctor/patients/{rehab_patient.id}/assign-program",
        headers=doctor_headers,
        json=payload,
    )
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY


def _morning_fact(patient_id, day: date) -> list[SessionModel]:
    return [
        SessionModel(
            id=str(uuid.uuid4()),
            patient_id=patient_id,
            exercise_id=exercise_id,
            started_at=datetime.combine(day, time(8, 0)),
            device="android",
            summary={
                "exercise_id": exercise_id,
                "total_reps": 10,
                "correct_reps": 10,
                "correct_ratio": 1.0,
                "rom": {},
                "technique_counts": {},
                "tracking_lost_count": 0,
                "tracked_ratio": 1.0,
                "duration_ms": 60_000,
                "summary_state": "completed",
                "slot": "morning",
            },
            reps=[],
            technique_events=[],
        )
        for exercise_id, _ in EXERCISES
    ]


def test_program_status_and_streak_metrics(client, db, doctor_headers, rehab_patient) -> None:
    start = date.today() - timedelta(days=2)
    payload = assign_payload(duration_days=5, enabled=("morning",))
    payload["start_date"] = start.isoformat()
    assert client.post(
        f"/api/v1/doctor/patients/{rehab_patient.id}/assign-program",
        headers=doctor_headers,
        json=payload,
    ).status_code == 204

    assignment = planning_service.active_assignment(db, rehab_patient.id)
    assert assignment is not None
    facts = _morning_fact(rehab_patient.id, start)
    assert program_status(assignment, [], start) == "Назначена"

    planning_service.mark_installed(db, rehab_patient.id, assignment.id)
    assert program_status(assignment, [], start) == "Установлена"
    assert program_status(assignment, facts, start) == "В процессе"

    assert streak_stats(assignment, facts, start + timedelta(days=2)) == (0, 1)
    facts += _morning_fact(rehab_patient.id, start + timedelta(days=2))
    assert streak_stats(assignment, facts, start + timedelta(days=2)) == (1, 0)
    assert program_status(assignment, facts, start + timedelta(days=5)) == "Выполнена"
