"""Агрегаты кабинета врача.

Математика повторяет демо-адаптер фронтенда 1:1
(`web/src/lib/aggregates.ts`): live- и демо-режимы кабинета должны показывать
одну и ту же динамику, расхождение сразу видно на защите.
"""

import math
from datetime import date

from app.models.session import Session as SessionModel
from app.models.user import User
from app.schemas.patient import (
    PatientOut,
    PatientOverviewOut,
    PatientTotals,
    ProgramExerciseOut,
    TrainingProgramOut,
)
from app.schemas.session import SessionOut


def patient_out(patient: User) -> PatientOut:
    """Пациент с назначенной программой (или без неё)."""
    program = patient.program
    assigned_at = patient.program_assigned_at
    enrolled = program is not None and assigned_at is not None
    return PatientOut(
        id=patient.id,
        full_name=patient.full_name,
        birth_year=patient.birth_year,
        program=(
            TrainingProgramOut(
                id=program.id,
                title=program.title,
                assigned_at=assigned_at,
                period_weeks=program.period_weeks,
                exercises=[
                    ProgramExerciseOut(
                        exercise_id=item.exercise_id,
                        sessions_per_week=item.sessions_per_week,
                        target_reps=item.target_reps,
                    )
                    for item in program.exercises
                ],
            )
            if enrolled
            else None
        ),
    )


def session_totals(sessions: list[SessionModel]) -> PatientTotals:
    """Суммы по сводкам сессий (аналог `sessionTotals`)."""
    total_reps = sum(session.summary.get("total_reps", 0) for session in sessions)
    correct_reps = sum(session.summary.get("correct_reps", 0) for session in sessions)
    tracked = [
        ratio
        for ratio in (session.summary.get("tracked_ratio") for session in sessions)
        if ratio is not None
    ]
    return PatientTotals(
        sessions=len(sessions),
        total_reps=total_reps,
        correct_reps=correct_reps,
        correct_ratio=correct_reps / total_reps if total_reps > 0 else None,
        avg_tracked_ratio=sum(tracked) / len(tracked) if tracked else None,
    )


def program_completion(
    patient: User,
    sessions: list[SessionModel],
    today: date | None = None,
) -> float | None:
    """Доля выполнения программы на дату `today` (аналог `programCompletion`).

    План растёт от даты назначения (по прошедшим неделям, не больше полного
    периода), факт — сессии упражнений программы с даты назначения.
    `None` — программы нет или план ещё нулевой (назначена сегодня).
    """
    program = patient.program
    assigned_at = patient.program_assigned_at
    if program is None or assigned_at is None or not program.exercises:
        return None

    today = today or date.today()
    elapsed_days = max(0, (today - assigned_at).days)
    elapsed_weeks = min(math.ceil(elapsed_days / 7), program.period_weeks)

    done = 0
    planned = 0
    for exercise in program.exercises:
        done += sum(
            1
            for session in sessions
            if session.exercise_id == exercise.exercise_id
            and session.started_at.date() >= assigned_at
        )
        planned += exercise.sessions_per_week * elapsed_weeks
    if planned == 0:
        return None
    return min(1.0, done / planned)


def patient_overview(
    patient: User,
    sessions: list[SessionModel],
    today: date | None = None,
) -> PatientOverviewOut:
    """Строка списка пациентов: агрегаты + последняя сессия (аналог `patientOverview`)."""
    ordered = sorted(sessions, key=lambda session: session.started_at, reverse=True)
    return PatientOverviewOut(
        patient=patient_out(patient),
        last_session=SessionOut.model_validate(ordered[0]) if ordered else None,
        totals=session_totals(ordered),
        program_completion=program_completion(patient, ordered, today),
    )
