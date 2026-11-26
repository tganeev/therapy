"""Пилотная программа реабилитации после инсульта."""

from collections import defaultdict
from datetime import date, datetime, time, timedelta
from math import ceil
from uuid import UUID

from sqlalchemy.orm import Session as DbSession

from app.models.planning import PlannedSession
from app.models.session import Session as SessionModel
from app.models.user import User
from app.rehab_program import STROKE_PROGRAM_TITLE, default_settings
from app.schemas.planning import (
    PilotAssignProgramIn,
    PilotSessionOut,
    PlannedSessionExerciseIn,
    PlannedSessionIn,
    ProgramAssignIn,
    RehabProgramSettingsIn,
    SessionTemplateExerciseIn,
    SessionTemplateIn,
)
from app.services.planning import active_assignment, assign_program, next_seq_no

_SLOTS = ((1, "08:00:00", "Утренний"), (2, "19:00:00", "Вечерний"))


def _default_settings() -> RehabProgramSettingsIn:
    return RehabProgramSettingsIn.model_validate(default_settings())


def build_assign_payload(
    payload: PilotAssignProgramIn,
    start_seq: int,
) -> ProgramAssignIn:
    settings = payload.settings or _default_settings()
    exercises = [
        SessionTemplateExerciseIn(
            exercise_id=item.exercise_id,
            sets=item.sets,
            reps_per_set=item.reps,
            order_in_session=index,
        )
        for index, item in enumerate(settings.exercises, start=1)
    ]
    templates = [
        SessionTemplateIn(
            seq_no=seq_no,
            title=title,
            time_of_day=time.fromisoformat(time_of_day),
            days_of_week=[1, 2, 3, 4, 5, 6, 7],
            exercises=exercises,
        )
        for seq_no, time_of_day, title in _SLOTS
    ]
    planned_exercises = [
        PlannedSessionExerciseIn.model_validate(item.model_dump()) for item in exercises
    ]
    planned: list[PlannedSessionIn] = []
    for offset in range(settings.duration_days):
        planned_date = payload.start_date + timedelta(days=offset)
        for order_in_day, time_of_day, _ in _SLOTS:
            planned.append(
                PlannedSessionIn(
                    date=planned_date,
                    order_in_day=order_in_day,
                    time_of_day=time.fromisoformat(time_of_day),
                    seq_no=start_seq + offset * len(_SLOTS) + order_in_day - 1,
                    exercises=planned_exercises,
                )
            )
    return ProgramAssignIn(
        title=STROKE_PROGRAM_TITLE,
        period_weeks=max(1, ceil(settings.duration_days / 7)),
        starts_on=payload.start_date,
        templates=templates,
        planned_sessions=planned,
        settings=settings,
        future_action="replace",
    )


def assign_stroke_program(
    db: DbSession,
    patient: User,
    payload: PilotAssignProgramIn,
    author: User | None,
):
    db.query(PlannedSession).filter(PlannedSession.patient_id == patient.id).delete(
        synchronize_session=False
    )
    db.flush()
    assign_payload = build_assign_payload(payload, next_seq_no(db, patient.id))
    return assign_program(db, patient, assign_payload, author)


def _slot(row: PlannedSession) -> str:
    if row.order_in_day == 1:
        return "morning"
    if row.order_in_day == 2:
        return "evening"
    return "morning" if row.time_of_day.hour < 12 else "evening"


def _facts_by_day_exercise(
    sessions: list[SessionModel],
) -> dict[tuple[date, str], list[SessionModel]]:
    result: dict[tuple[date, str], list[SessionModel]] = defaultdict(list)
    for session in sessions:
        result[(session.started_at.date(), session.exercise_id)].append(session)
    return result


def _session_out(
    row: PlannedSession,
    facts: dict[tuple[date, str], list[SessionModel]],
) -> PilotSessionOut:
    matched = [facts.get((row.date, item.exercise_id), []) for item in row.exercises]
    completed = all(matched)
    sessions = [session for group in matched for session in group]
    duration_ms = sum(session.summary.get("duration_ms", 0) for session in sessions)
    return PilotSessionOut(
        id=str(row.id),
        date=row.date,
        slot=_slot(row),
        status="COMPLETED" if completed else "PENDING",
        duration_seconds=int(duration_ms / 1000) if completed else None,
        reps_done=(
            sum(session.summary.get("total_reps", 0) for session in sessions) if completed else None
        ),
        reps_plan=sum(item.sets * item.reps_per_set for item in row.exercises),
    )


def pilot_sessions(
    db: DbSession,
    patient_id: UUID,
    from_date: date,
    to_date: date,
) -> list[PilotSessionOut]:
    assignment = active_assignment(db, patient_id)
    if assignment is None:
        return []
    facts_rows = (
        db.query(SessionModel)
        .filter(
            SessionModel.patient_id == patient_id,
            SessionModel.started_at >= datetime.combine(from_date, time.min),
            SessionModel.started_at <= datetime.combine(to_date, time.max),
        )
        .all()
    )
    facts = _facts_by_day_exercise(facts_rows)
    planned = [row for row in assignment.planned_sessions if from_date <= row.date <= to_date]
    planned.sort(key=lambda row: (row.date, row.order_in_day))
    return [_session_out(row, facts) for row in planned]


def completed_complexes_today(
    assignment,
    sessions: list[SessionModel],
    today: date | None = None,
) -> int:
    today = today or date.today()
    facts = _facts_by_day_exercise(sessions)
    done_slots = set()
    for row in assignment.planned_sessions:
        if row.date != today:
            continue
        if all(facts.get((row.date, item.exercise_id)) for item in row.exercises):
            done_slots.add(_slot(row))
    return min(len(done_slots), 2)
