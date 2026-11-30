"""Пилотная программа реабилитации после инсульта."""

from collections import defaultdict
from datetime import date, datetime, time, timedelta
from math import ceil
from uuid import UUID
from app.schemas.rehab import RehabExerciseSettingsIn, RehabProgramSettingsIn
from sqlalchemy.orm import Session as DbSession

from app.models.planning import PlannedSession, ProgramAssignment
from app.models.session import Session as SessionModel
from app.models.user import User
from app.rehab_program import (
    MEASUREMENT_EXERCISE_ID,
    SLOTS,
    STROKE_PROGRAM_TITLE,
    default_settings,
)
from app.schemas.patient import ProgramStatus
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

_SLOTS = SLOTS


def _default_settings() -> RehabProgramSettingsIn:
    return RehabProgramSettingsIn.model_validate(default_settings())


def _measurement_last(
    exercises: list[RehabExerciseSettingsIn],
) -> list[RehabExerciseSettingsIn]:
    return [
        item for item in exercises if item.exercise_id != MEASUREMENT_EXERCISE_ID
    ] + [
        item for item in exercises if item.exercise_id == MEASUREMENT_EXERCISE_ID
    ]


def _ordered_settings(settings: RehabProgramSettingsIn) -> RehabProgramSettingsIn:
    return settings.model_copy(
        update={
            "complexes": {
                slot: complex_settings.model_copy(
                    update={"exercises": _measurement_last(complex_settings.exercises)}
                )
                for slot, complex_settings in settings.complexes.items()
            },
            "exercises": (
                _measurement_last(settings.exercises) if settings.exercises is not None else None
            ),
        }
    )


def build_assign_payload(
    payload: PilotAssignProgramIn,
    start_seq: int,
) -> ProgramAssignIn:
    settings = _ordered_settings(payload.settings or _default_settings())
    active_slots = [
        (slot, time_of_day, title)
        for slot, time_of_day, title in _SLOTS
        if settings.complexes[slot].enabled
    ]
    exercises_by_slot = {
        slot: [
            SessionTemplateExerciseIn(
                exercise_id=item.exercise_id,
                sets=item.sets,
                reps_per_set=item.reps,
                order_in_session=index,
            )
            for index, item in enumerate(settings.complexes[slot].exercises, start=1)
        ]
        for slot, _, _ in active_slots
    }
    planned_by_slot = {
        slot: [PlannedSessionExerciseIn.model_validate(item.model_dump()) for item in exercises]
        for slot, exercises in exercises_by_slot.items()
    }
    templates = [
        SessionTemplateIn(
            seq_no=seq_no,
            title=f"{title} комплекс",
            time_of_day=time.fromisoformat(time_of_day),
            days_of_week=[1, 2, 3, 4, 5, 6, 7],
            exercises=exercises_by_slot[slot],
        )
        for seq_no, (slot, time_of_day, title) in enumerate(active_slots, start=1)
    ]
    planned: list[PlannedSessionIn] = []
    for offset in range(settings.duration_days):
        planned_date = payload.start_date + timedelta(days=offset)
        for order_in_day, (slot, time_of_day, _) in enumerate(active_slots, start=1):
            planned.append(
                PlannedSessionIn(
                    date=planned_date,
                    order_in_day=order_in_day,
                    time_of_day=time.fromisoformat(time_of_day),
                    seq_no=start_seq + offset * len(active_slots) + order_in_day - 1,
                    exercises=planned_by_slot[slot],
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
    hour = row.time_of_day.hour
    if hour < 11:
        return "morning"
    if hour < 16:
        return "day"
    return "evening"


_FACT_SLOTS = {"morning", "day", "evening"}


def _facts_by_day_exercise(
    sessions: list[SessionModel],
) -> dict[tuple[date, str | None, str], list[SessionModel]]:
    result: dict[tuple[date, str | None, str], list[SessionModel]] = defaultdict(list)
    for session in sessions:
        slot = (session.summary or {}).get("slot")
        if slot not in _FACT_SLOTS:
            slot = None
        result[(session.started_at.date(), slot, session.exercise_id)].append(session)
    return result


def _matched_facts(
    row: PlannedSession,
    facts: dict[tuple[date, str | None, str], list[SessionModel]],
) -> list[list[SessionModel]]:
    slot = _slot(row)
    matched = []
    for item in row.exercises:
        group = facts.get((row.date, slot, item.exercise_id))
        if not group:
            # Legacy-сессии до появления `summary.slot` подходят любому комплексу.
            group = facts.get((row.date, None, item.exercise_id), [])
        matched.append(group)
    return matched


def _vital(sessions: list[SessionModel], key: str) -> int | None:
    for session in sessions:
        value = (session.summary or {}).get(key)
        if isinstance(value, int):
            return value
    return None


def _session_out(
    row: PlannedSession,
    facts: dict[tuple[date, str | None, str], list[SessionModel]],
) -> PilotSessionOut:
    matched = _matched_facts(row, facts)
    completed = bool(matched) and all(matched)
    sessions = [session for group in matched for session in group]
    duration_ms = sum(session.summary.get("duration_ms", 0) for session in sessions)
    return PilotSessionOut(
        id=str(row.id),
        date=row.date,
        slot=_slot(row),
        status="COMPLETED" if completed else "PENDING",
        duration_seconds=int(duration_ms / 1000) if completed else None,
        systolic=_vital(sessions, "systolic") if completed else None,
        diastolic=_vital(sessions, "diastolic") if completed else None,
        pulse=_vital(sessions, "pulse") if completed else None,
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


def enabled_complex_count(assignment: ProgramAssignment) -> int:
    settings = RehabProgramSettingsIn.model_validate(assignment.settings or default_settings())
    return sum(1 for item in settings.complexes.values() if item.enabled)


def program_end_date(
    assignment: ProgramAssignment,
    today: date | None = None,
) -> date:
    """Последний день программы (или сегодня, если программа ещё идёт)."""
    settings = RehabProgramSettingsIn.model_validate(assignment.settings or default_settings())
    end = assignment.starts_on + timedelta(days=max(1, settings.duration_days) - 1)
    if today is not None and end > today:
        return today
    return end


def completed_complexes_by_day(
    assignment: ProgramAssignment,
    sessions: list[SessionModel],
    to_date: date | None = None,
) -> dict[date, set[str]]:
    """Дни, в которые закрыт хотя бы один комплекс, и их комплексы."""
    facts = _facts_by_day_exercise(sessions)
    result: dict[date, set[str]] = defaultdict(set)
    for row in assignment.planned_sessions:
        if to_date is not None and row.date > to_date:
            continue
        matched = _matched_facts(row, facts)
        if matched and all(matched):
            result[row.date].add(_slot(row))
    return result


def completed_complexes_today(
    assignment: ProgramAssignment,
    sessions: list[SessionModel],
    today: date | None = None,
) -> int:
    today = today or date.today()
    done_slots = completed_complexes_by_day(assignment, sessions, today).get(today, set())
    return min(len(done_slots), enabled_complex_count(assignment))


def streak_stats(
    assignment: ProgramAssignment,
    sessions: list[SessionModel],
    today: date | None = None,
) -> tuple[int, int]:
    """`(strike, miss)`: серия дней с выполнением и число пропущенных дней.

    Текущий день ещё не считается пропуском: `miss` увеличивается на
    следующий день. Выполнение комплекса сегодня обнуляет `miss` и увеличивает
    `strike` на 1.
    """
    today = today or date.today()
    end = program_end_date(assignment, today)
    if end < assignment.starts_on:
        return 0, 0
    done_by_day = completed_complexes_by_day(assignment, sessions, end)

    strike = 0
    miss = 0
    day = assignment.starts_on
    while day < end:
        if done_by_day.get(day):
            strike += 1
            miss = 0
        else:
            strike = 0
            miss += 1
        day += timedelta(days=1)

    if done_by_day.get(end):
        strike += 1
        miss = 0
    return strike, miss


def program_status(
    assignment: ProgramAssignment | None,
    sessions: list[SessionModel],
    today: date | None = None,
) -> ProgramStatus | None:
    """Статус программы в списке пациентов."""
    if assignment is None:
        return None
    today = today or date.today()
    settings = RehabProgramSettingsIn.model_validate(assignment.settings or default_settings())
    last_day = assignment.starts_on + timedelta(days=max(1, settings.duration_days) - 1)
    if today > last_day:
        return "Выполнена"
    if completed_complexes_by_day(assignment, sessions, today):
        return "В процессе"
    if assignment.installed_at is not None:
        return "Установлена"
    return "Назначена"
