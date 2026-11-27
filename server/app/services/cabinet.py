"""Агрегаты кабинета врача.

Математика повторяет демо-адаптер фронтенда 1:1
(`web/src/lib/aggregates.ts`): live- и демо-режимы кабинета должны показывать
одну и ту же динамику, расхождение сразу видно на защите.
"""

import math
from collections import defaultdict
from datetime import date

from app.models.planning import ProgramAssignment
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
from app.services import rehab_program as rehab_service


def program_from_assignment(assignment: ProgramAssignment) -> TrainingProgramOut:
    """Программа из нового назначения: агрегат по уникальным упражнениям.

    В плане одно упражнение может встречаться в нескольких шаблонах с разными
    подходами. Для списка пациентов достаточно одной строки на упражнение:
    берём максимальные `sets` и `reps_per_set` (самый требовательный вариант),
    дни недели — объединение по всем шаблонам.
    """
    sets_by_exercise: dict[str, int] = {}
    reps_by_exercise: dict[str, int] = {}
    days_by_exercise: dict[str, set[int]] = defaultdict(set)
    for template in assignment.templates:
        for item in template.exercises:
            key = item.exercise_id
            sets_by_exercise[key] = max(sets_by_exercise.get(key, 0), item.sets)
            reps_by_exercise[key] = max(reps_by_exercise.get(key, 0), item.reps_per_set)
            days_by_exercise[key].update(template.days_of_week or [])

    return TrainingProgramOut(
        id=str(assignment.id),
        title=assignment.title,
        assigned_at=assignment.starts_on,
        period_weeks=assignment.period_weeks,
        installed_at=assignment.installed_at,
        exercises=[
            ProgramExerciseOut(
                exercise_id=exercise_id,
                sessions_per_week=len(days_by_exercise.get(exercise_id, set())),
                target_reps=sets_by_exercise[exercise_id] * reps_by_exercise[exercise_id],
            )
            for exercise_id in sorted(sets_by_exercise)
        ],
    )


def patient_out(patient: User, assignment: ProgramAssignment | None = None) -> PatientOut:
    """Пациент с назначенной программой.

    Приоритет — новое назначение (`program_assignments`); если его нет,
    используется legacy-программа (`users.program_id`) для обратной
    совместимости с демо-данными и старыми тестами.
    """
    if assignment is not None:
        return PatientOut(
            id=patient.id,
            full_name=patient.full_name,
            login=patient.login,
            birth_year=patient.birth_year,
            program=program_from_assignment(assignment),
        )

    program = patient.program
    assigned_at = patient.program_assigned_at
    enrolled = program is not None and assigned_at is not None
    return PatientOut(
        id=patient.id,
        full_name=patient.full_name,
        birth_year=patient.birth_year,
        login=patient.login,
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


def planned_completion(
    assignment: ProgramAssignment,
    sessions: list[SessionModel],
    today: date | None = None,
) -> float | None:
    """Выполнение плана на дату `today`: доля закрытых плановых упражнений.

    Считается по `planned_sessions`: план закрыт, если на дату занятия
    (<= today) есть факт-сессия с тем же `exercise_id`. Учитываются только
    занятия «не в будущем» — иначе процент всегда был бы занижен.

    `None`, если в плане ещё нет прошедших или сегодняшних занятий.
    """
    today = today or date.today()
    done_exercise_ids = {(session.started_at.date(), session.exercise_id) for session in sessions}

    planned = 0
    done = 0
    for planned_session in assignment.planned_sessions:
        if planned_session.date > today:
            continue
        for item in planned_session.exercises:
            planned += 1
            if (planned_session.date, item.exercise_id) in done_exercise_ids:
                done += 1
    if planned == 0:
        return None
    return min(1.0, done / planned)


def patient_overview(
    patient: User,
    sessions: list[SessionModel],
    today: date | None = None,
    assignment: ProgramAssignment | None = None,
) -> PatientOverviewOut:
    """Строка списка пациентов: агрегаты + последняя сессия (аналог `patientOverview`).

    Если передано новое назначение — процент считается по плану
    (`planned_completion`); иначе используется legacy-математика.
    """
    ordered = sorted(sessions, key=lambda session: session.started_at, reverse=True)
    if assignment is not None:
        completion = planned_completion(assignment, ordered, today)
        if completion is None:
            # План есть, но прошедших занятий ещё нет (назначен на будущее).
            completion = 0.0
    else:
        completion = program_completion(patient, ordered, today)
    strike, miss = (
        rehab_service.streak_stats(assignment, ordered, today)
        if assignment is not None
        else (0, 0)
    )
    return PatientOverviewOut(
        patient=patient_out(patient, assignment),
        last_session=SessionOut.model_validate(ordered[0]) if ordered else None,
        totals=session_totals(ordered),
        program_completion=completion,
        today_completed=(
            rehab_service.completed_complexes_today(assignment, ordered, today)
            if assignment is not None
            else 0
        ),
        today_total=(
            rehab_service.enabled_complex_count(assignment) if assignment is not None else 0
        ),
        program_status=rehab_service.program_status(assignment, ordered, today),
        strike=strike,
        miss=miss,
    )
