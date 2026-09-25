"""Кабинет врача: агрегаты сверяются с демо-контуром.

Ожидания считаются из `build_demo()` — той же функции, что питает демо-режим
фронтенда (`web/src/data/demo.json`) и серверный сид, — по математике
`web/src/lib/aggregates.ts`. Так расхождение live- и демо-контуров ловится
тестом, а не на защите.
"""

import math
import uuid
from collections import defaultdict
from datetime import date, datetime

import pytest
from gen_demo_data import build_demo

from scripts.seed_demo import DEMO_PASSWORD, seed

DOCTOR_EMAIL = "demo@lfk.local"


@pytest.fixture()
def seeded(db) -> dict:
    """Демо-данные в тестовой БД (источник ожиданий)."""
    return seed(db)


@pytest.fixture()
def demo_headers(client, db, seeded) -> dict[str, str]:
    """Токен demo-врача (сид создаёт его с паролем `DEMO_PASSWORD`)."""
    response = client.post(
        "/api/v1/auth/login",
        json={"email": DOCTOR_EMAIL, "password": DEMO_PASSWORD},
    )
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _totals(sessions: list[dict]) -> dict:
    """Порт `sessionTotals` из web/src/lib/aggregates.ts."""
    total_reps = sum(s["summary"]["total_reps"] for s in sessions)
    correct_reps = sum(s["summary"]["correct_reps"] for s in sessions)
    tracked = [
        s["summary"]["tracked_ratio"] for s in sessions if s["summary"]["tracked_ratio"] is not None
    ]
    return {
        "sessions": len(sessions),
        "total_reps": total_reps,
        "correct_reps": correct_reps,
        "correct_ratio": correct_reps / total_reps if total_reps > 0 else None,
        "avg_tracked_ratio": sum(tracked) / len(tracked) if tracked else None,
    }


def _completion(patient: dict, sessions: list[dict], today: date) -> float | None:
    """Порт `programCompletion` из web/src/lib/aggregates.ts."""
    program = patient["program"]
    if not program or not program["exercises"]:
        return None
    assigned_at = date.fromisoformat(program["assigned_at"])
    elapsed_days = max(0, (today - assigned_at).days)
    elapsed_weeks = min(math.ceil(elapsed_days / 7), program["period_weeks"])

    done = 0
    planned = 0
    for exercise in program["exercises"]:
        done += sum(
            1
            for session in sessions
            if session["exercise_id"] == exercise["exercise_id"]
            and datetime.fromisoformat(session["started_at"]).date() >= assigned_at
        )
        planned += exercise["sessions_per_week"] * elapsed_weeks
    if planned == 0:
        return None
    return min(1.0, done / planned)


def _sessions_by_demo_patient(demo: dict) -> dict[str, list[dict]]:
    grouped: dict[str, list[dict]] = defaultdict(list)
    for session in demo["sessions"]:
        grouped[session["patient_id"]].append(session)
    return {
        patient_id: sorted(rows, key=lambda s: s["started_at"], reverse=True)
        for patient_id, rows in grouped.items()
    }


def test_patients_aggregates_match_demo(client, seeded, demo_headers) -> None:
    response = client.get("/api/v1/doctor/patients", headers=demo_headers)
    assert response.status_code == 200
    rows = response.json()
    assert len(rows) == len(seeded["patients"])

    sessions_by_patient = _sessions_by_demo_patient(seeded)
    by_name = {row["patient"]["full_name"]: row for row in rows}
    # В списке только пациенты: учётка врача из сида в него не попадает.
    assert set(by_name) == {patient["full_name"] for patient in seeded["patients"]}

    today = date.fromisoformat(seeded["anchor_date"])
    for patient in seeded["patients"]:
        row = by_name[patient["full_name"]]
        sessions = sessions_by_patient.get(patient["id"], [])

        assert row["patient"]["birth_year"] == patient["birth_year"]
        assert row["patient"]["program"]["id"] == patient["program"]["id"]
        assert row["patient"]["program"]["assigned_at"] == patient["program"]["assigned_at"]
        assert row["patient"]["program"]["period_weeks"] == patient["program"]["period_weeks"]
        assert row["patient"]["program"]["exercises"] == patient["program"]["exercises"]
        assert row["totals"] == _totals(sessions)

        expected_completion = _completion(patient, sessions, today)
        if expected_completion is None:
            assert row["program_completion"] is None
        else:
            assert row["program_completion"] == pytest.approx(expected_completion)

        if sessions:
            assert row["last_session"]["id"] == sessions[0]["id"]
            assert row["last_session"]["started_at"] == sessions[0]["started_at"]
        else:
            # Пациент без сессий (в демо-наборе есть и такой случай).
            assert row["last_session"] is None


def test_patients_sorted_by_last_session(client, seeded, demo_headers) -> None:
    rows = client.get("/api/v1/doctor/patients", headers=demo_headers).json()
    started = [row["last_session"]["started_at"] for row in rows if row["last_session"]]
    assert started == sorted(started, reverse=True)


def test_patient_detail_sessions_desc(client, seeded, demo_headers) -> None:
    demo_patient = seeded["patients"][0]
    rows = client.get("/api/v1/doctor/patients", headers=demo_headers).json()
    patient_id = next(
        row["patient"]["id"]
        for row in rows
        if row["patient"]["full_name"] == demo_patient["full_name"]
    )

    response = client.get(f"/api/v1/doctor/patients/{patient_id}", headers=demo_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["patient"]["id"] == patient_id
    assert body["patient"]["program"]["id"] == demo_patient["program"]["id"]

    expected_ids = {
        session["id"]
        for session in seeded["sessions"]
        if session["patient_id"] == demo_patient["id"]
    }
    assert {session["id"] for session in body["sessions"]} == expected_ids
    started = [session["started_at"] for session in body["sessions"]]
    assert started == sorted(started, reverse=True)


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
    """Страховка: ожидания теста имеют смысл, только если демо-набор не пуст."""
    demo = build_demo()
    assert demo["patients"] and demo["sessions"]
    assert len(demo["sessions"]) == 29
