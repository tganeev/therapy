"""Тесты назначения программы: пациент, план, переназначение."""

import uuid
from datetime import date, time

import pytest

from app.core.security import hash_password
from app.models.user import User

PATIENT_ID = uuid.UUID("4a1b2c3d-0000-4000-8000-000000000001")


@pytest.fixture()
def patient(db) -> User:
    user = User(
        id=PATIENT_ID,
        login="progdemo",
        password_hash=hash_password("x"),
        full_name="Иванова Анна Сергеевна",
        role="patient",
        birth_year=1992,
    )
    db.add(user)
    db.commit()
    return user


def program_payload(**overrides) -> dict:
    """Два шаблона: утренний (пн/ср/пт) и вечерний (вт/чт)."""
    payload = {
        "title": "Реабилитация колена, недели 1–2",
        "period_weeks": 2,
        "starts_on": "2026-10-19",  # понедельник
        "templates": [
            {
                "seq_no": 1,
                "title": "Утренний",
                "time_of_day": "08:00:00",
                "days_of_week": [1, 3, 5],
                "exercises": [
                    {"exercise_id": "squat", "sets": 3, "reps_per_set": 10, "order_in_session": 1},
                    {
                        "exercise_id": "knee_flexion",
                        "sets": 2,
                        "reps_per_set": 15,
                        "order_in_session": 2,
                    },
                ],
            },
            {
                "seq_no": 2,
                "title": "Вечерний",
                "time_of_day": "19:00:00",
                "days_of_week": [2, 4],
                "exercises": [
                    {"exercise_id": "squat", "sets": 2, "reps_per_set": 8, "order_in_session": 1},
                ],
            },
        ],
    }
    payload.update(overrides)
    return payload


def test_create_patient(client, doctor_headers) -> None:
    response = client.post(
        "/api/v1/doctor/patients",
        headers=doctor_headers,
        json={"login": "  NEWDEMOX ", "password": "patient-pass"},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["login"] == "newdemox"
    assert body["role"] == "patient"
    assert body["initial_password"] == "patient-pass"


def test_create_patient_duplicate_login(client, doctor_headers, patient) -> None:
    response = client.post(
        "/api/v1/doctor/patients",
        headers=doctor_headers,
        json={"login": patient.login, "password": "patient-pass"},
    )
    assert response.status_code == 409
    assert response.json()["detail"] == "Пользователь с таким логином уже существует"


def test_create_patient_requires_doctor(client, patient_headers) -> None:
    response = client.post(
        "/api/v1/doctor/patients",
        headers=patient_headers,
        json={"login": "someonex", "password": "patient-pass"},
    )
    assert response.status_code == 403


def test_get_program_without_assignment(client, doctor_headers, patient) -> None:
    response = client.get(f"/api/v1/doctor/patients/{patient.id}/program", headers=doctor_headers)
    assert response.status_code == 404
    assert response.json()["detail"] == "Программа не назначена"


def test_assign_program_generates_plan(client, doctor_headers, patient) -> None:
    response = client.put(
        f"/api/v1/doctor/patients/{patient.id}/program",
        headers=doctor_headers,
        json=program_payload(),
    )
    assert response.status_code == 201
    body = response.json()
    # 2 недели: пн/ср/пт × 2 = 6 утренних, вт/чт × 2 = 4 вечерних → 10
    assert len(body["planned_sessions"]) == 10
    assert len(body["templates"]) == 2
    assert len(body["history"]) == 1

    first = body["planned_sessions"][0]
    assert first["date"] == "2026-10-19"
    assert first["order_in_day"] == 1
    assert first["time_of_day"] == "08:00:00"
    assert len(first["exercises"]) == 2
    assert first["exercises"][0]["exercise_id"] == "squat"
    assert first["exercises"][0]["sets"] == 3

    seqs = [item["seq_no"] for item in body["planned_sessions"]]
    assert seqs == sorted(seqs)
    assert seqs[0] == 1


def test_assign_program_two_sessions_one_day(client, doctor_headers, patient) -> None:
    """Оба шаблона на один день — order_in_day 1 и 2, порядок по времени."""
    payload = program_payload()
    payload["templates"][0]["days_of_week"] = [1]
    payload["templates"][1]["days_of_week"] = [1]
    payload["period_weeks"] = 1

    response = client.put(
        f"/api/v1/doctor/patients/{patient.id}/program",
        headers=doctor_headers,
        json=payload,
    )
    assert response.status_code == 201
    sessions = response.json()["planned_sessions"]
    assert len(sessions) == 2
    assert {item["order_in_day"] for item in sessions} == {1, 2}
    assert sessions[0]["time_of_day"] == "08:00:00"
    assert sessions[1]["time_of_day"] == "19:00:00"


def test_reassign_closes_previous(client, doctor_headers, patient) -> None:
    first = client.put(
        f"/api/v1/doctor/patients/{patient.id}/program",
        headers=doctor_headers,
        json=program_payload(),
    )
    assert first.status_code == 201

    second = client.put(
        f"/api/v1/doctor/patients/{patient.id}/program",
        headers=doctor_headers,
        json=program_payload(title="Новая программа", starts_on="2026-11-02"),
    )
    assert second.status_code == 200
    body = second.json()
    assert body["assignment"]["title"] == "Новая программа"
    assert len(body["history"]) == 2

    old = next(item for item in body["history"] if item["title"] != "Новая программа")
    assert old["ended_at"] == "2026-11-01"

    seqs = [item["seq_no"] for item in body["planned_sessions"]]
    assert min(seqs) == 11  # нумерация сквозная


def test_assign_with_manual_plan(client, doctor_headers, patient) -> None:
    payload = program_payload()
    payload["planned_sessions"] = [
        {
            "date": "2026-10-20",
            "order_in_day": 1,
            "time_of_day": "10:30:00",
            "seq_no": 1,
            "note": "перенесено",
            "exercises": [
                {"exercise_id": "squat", "sets": 4, "reps_per_set": 12, "order_in_session": 1},
            ],
        }
    ]
    response = client.put(
        f"/api/v1/doctor/patients/{patient.id}/program",
        headers=doctor_headers,
        json=payload,
    )
    assert response.status_code == 201
    sessions = response.json()["planned_sessions"]
    assert len(sessions) == 1
    assert sessions[0]["date"] == "2026-10-20"
    assert sessions[0]["note"] == "перенесено"
    assert sessions[0]["exercises"][0]["sets"] == 4


def test_assign_unknown_patient(client, doctor_headers) -> None:
    response = client.put(
        f"/api/v1/doctor/patients/{uuid.uuid4()}/program",
        headers=doctor_headers,
        json=program_payload(),
    )
    assert response.status_code == 404


def test_week_dates_helper() -> None:
    """Понедельник + пн/ср/пт на 2 недели даёт 6 дат."""
    from app.services.planning import _weeks_dates

    dates = _weeks_dates(date(2026, 10, 19), 2, [1, 3, 5])
    assert len(dates) == 6
    assert dates[0] == date(2026, 10, 19)
    assert dates[-1] == date(2026, 10, 30)


def test_completion_counts_all_planned_complexes(client, db, doctor_headers, patient) -> None:
    """Процент выполнения считается по всем назначенным комплексам."""
    from datetime import datetime as dt

    from app.models.session import Session as SessionModel
    from app.services.cabinet import planned_completion
    from app.services.planning import active_assignment

    # Одна неделя, оба шаблона на понедельник: 2 занятия в один день
    payload = program_payload()
    payload["templates"][0]["days_of_week"] = [1]
    payload["templates"][1]["days_of_week"] = [1]
    payload["period_weeks"] = 1
    client.put(
        f"/api/v1/doctor/patients/{patient.id}/program",
        headers=doctor_headers,
        json=payload,
    )

    db.expire_all()  # видеть изменения, сделанные через HTTP-клиент
    assignment = active_assignment(db, patient.id)
    assert assignment is not None

    # План из двух комплексов: до старта и в день занятий без фактов — 0 %.
    before = date(2026, 10, 18)
    assert planned_completion(assignment, [], before) == 0.0

    on_day = date(2026, 10, 19)
    assert planned_completion(assignment, [], on_day) == 0.0

    # Утренний комплекс (squat + knee_flexion) ещё не закрыт, вечерний
    # (squat) закрыт одной факт-сессией → 1 из 2 комплексов.
    fact = SessionModel(
        id="fee00000-0000-4000-8000-000000000001",
        patient_id=patient.id,
        exercise_id="squat",
        started_at=dt(2026, 10, 19, 10, 0),
        device="android",
        summary={"total_reps": 10, "correct_reps": 8},
        reps=[],
        technique_events=[],
    )
    db.add(fact)
    db.commit()
    assert planned_completion(assignment, [fact], on_day) == pytest.approx(1 / 2)

    knee_fact = SessionModel(
        id="fee00000-0000-4000-8000-000000000002",
        patient_id=patient.id,
        exercise_id="knee_flexion",
        started_at=dt(2026, 10, 19, 11, 0),
        device="android",
        summary={"total_reps": 10, "correct_reps": 8},
        reps=[],
        technique_events=[],
    )
    db.add(knee_fact)
    db.commit()
    assert planned_completion(assignment, [fact, knee_fact], on_day) == pytest.approx(1.0)


def test_patient_overview_uses_plan(client, doctor_headers, patient) -> None:
    """Список пациентов отдаёт программу из назначения с днями недели."""
    payload = program_payload()
    payload["period_weeks"] = 1
    client.put(
        f"/api/v1/doctor/patients/{patient.id}/program",
        headers=doctor_headers,
        json=payload,
    )
    response = client.get("/api/v1/doctor/patients", headers=doctor_headers)
    assert response.status_code == 200
    row = next(item for item in response.json() if item["patient"]["id"] == str(patient.id))
    program = row["patient"]["program"]
    assert program["title"] == "Реабилитация колена, недели 1–2"
    assert program["period_weeks"] == 1
    by_id = {item["exercise_id"]: item for item in program["exercises"]}
    # squat: 3 подхода × 10 повторов = 30; дни — объединение пн/ср/пт и вт/чт
    assert by_id["squat"]["target_reps"] == 30
    assert by_id["squat"]["sessions_per_week"] == 5


def test_schema_days_and_password() -> None:
    from app.schemas.planning import SessionTemplateIn
    from app.services.planning import generate_password

    template = SessionTemplateIn(
        seq_no=1,
        title="Тест",
        time_of_day=time(8, 0),
        days_of_week=[5, 1, 3],
        exercises=[{"exercise_id": "squat", "sets": 1, "reps_per_set": 1, "order_in_session": 1}],
    )
    assert sorted(template.days_of_week) == [1, 3, 5]

    password = generate_password()
    assert len(password) == 12
    assert all(ch.isalnum() for ch in password)
