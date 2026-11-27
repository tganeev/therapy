"""Планирование: генерация плана из шаблонов, назначение, пароли пациентов.

Генерация: для каждого шаблона берём его `days_of_week` (1..7, пн=1) и
разворачиваем на `period_weeks` недель от `starts_on`. В один день может
попасть несколько шаблонов — им присваивается `order_in_day` 1, 2, 3…
`seq_no` — сквозной номер сессии от старта лечения; при переназначении
продолжается, не сбрасывается.
"""

import secrets
import uuid
from datetime import date, datetime, timedelta

from sqlalchemy.orm import Session as DbSession

from app.models.planning import (
    PlannedSession,
    PlannedSessionExercise,
    ProgramAssignment,
    SessionTemplate,
    SessionTemplateExercise,
)
from app.models.user import User
from app.schemas.planning import (
    PlannedSessionExerciseOut,
    PlannedSessionOut,
    ProgramAssignIn,
    ProgramAssignmentOut,
    ProgramDetailOut,
    SessionTemplateExerciseOut,
    SessionTemplateOut,
)

# Пароль: 12 символов, латиница + цифры, без похожих друг на друга
# (0/O, 1/l/I) — чтобы врач мог продиктовать его по телефону.
_PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"
_PASSWORD_LENGTH = 12


def generate_password() -> str:
    """Случайный пароль для нового пациента."""
    return "".join(secrets.choice(_PASSWORD_ALPHABET) for _ in range(_PASSWORD_LENGTH))


# Осмысленные логины из пары слов: kindstep, bravemove, gentlecare...
_LOGIN_PREFIXES = (
    "kind",
    "brave",
    "gentle",
    "smart",
    "bright",
    "calm",
    "strong",
    "happy",
    "steady",
    "active",
    "care",
    "move",
    "vital",
    "fresh",
    "light",
    "warm",
)
_LOGIN_SUFFIXES = (
    "step",
    "move",
    "care",
    "life",
    "flow",
    "body",
    "mind",
    "fit",
    "health",
    "balance",
    "friend",
    "path",
    "start",
    "helper",
    "progress",
)
_LOGIN_ATTEMPTS = 20


def generate_login() -> str:
    """Читаемый логин вида «прилагательное + существительное»."""
    return f"{secrets.choice(_LOGIN_PREFIXES)}{secrets.choice(_LOGIN_SUFFIXES)}"


def generate_unique_login(db: DbSession) -> str:
    """Свободный логин; после 10 неудачных попыток — RuntimeError."""
    for _ in range(_LOGIN_ATTEMPTS):
        login = generate_login()
        if db.query(User.id).filter(User.login == login).first() is None:
            return login
    raise RuntimeError("Не удалось сгенерировать свободный логин")


def active_assignment(db: DbSession, patient_id: uuid.UUID) -> ProgramAssignment | None:
    """Текущее (не закрытое) назначение пациента."""
    return (
        db.query(ProgramAssignment)
        .filter(
            ProgramAssignment.patient_id == patient_id,
            ProgramAssignment.ended_at.is_(None),
        )
        .order_by(ProgramAssignment.starts_on.desc())
        .first()
    )


def mark_installed(
    db: DbSession,
    patient_id: uuid.UUID,
    assignment_id: uuid.UUID | None = None,
) -> ProgramAssignment | None:
    """Отмечает установку активного назначения на устройстве пациента."""
    query = db.query(ProgramAssignment).filter(
        ProgramAssignment.patient_id == patient_id,
        ProgramAssignment.ended_at.is_(None),
    )
    if assignment_id is not None:
        query = query.filter(ProgramAssignment.id == assignment_id)
    assignment = query.order_by(ProgramAssignment.starts_on.desc()).first()
    if assignment is None:
        return None
    assignment.installed_at = datetime.now()
    db.commit()
    db.refresh(assignment)
    return assignment


def assignment_history(db: DbSession, patient_id: uuid.UUID) -> list[ProgramAssignment]:
    """Все назначения пациента, новые сверху."""
    return (
        db.query(ProgramAssignment)
        .filter(ProgramAssignment.patient_id == patient_id)
        .order_by(ProgramAssignment.starts_on.desc(), ProgramAssignment.created_at.desc())
        .all()
    )


def next_seq_no(db: DbSession, patient_id: uuid.UUID) -> int:
    """Следующий сквозной номер сессии для пациента (1, если плана не было)."""
    last = (
        db.query(PlannedSession.seq_no)
        .filter(PlannedSession.patient_id == patient_id)
        .order_by(PlannedSession.seq_no.desc())
        .first()
    )
    return (last[0] + 1) if last else 1


def _weeks_dates(starts_on: date, period_weeks: int, days_of_week: list[int]) -> list[date]:
    """Все даты периода, попадающие на указанные дни недели.

    `starts_on` считается первым днём первой недели: неделя N — это
    `starts_on + 7*(N-1)` … `+6`. Дни недели — ISO (пн=1).
    """
    result: list[date] = []
    for week in range(period_weeks):
        week_start = starts_on + timedelta(days=7 * week)
        for offset in range(7):
            day = week_start + timedelta(days=offset)
            if day.isoweekday() in days_of_week:
                result.append(day)
    return sorted(set(result))


def generate_plan(
    assignment: ProgramAssignment,
    templates: list[SessionTemplate],
    start_seq: int,
) -> list[PlannedSession]:
    """Разворачивает шаблоны в план по конкретным датам.

    Порядок нумерации: **хронологический** — сначала по дате, затем по
    времени занятия, затем по `seq_no` шаблона. Поэтому `seq_no` у плана
    монотонно растёт с датой, даже если шаблоны заданы не по порядку.

    `order_in_day` — позиция занятия внутри дня (1, 2, 3…).
    """
    per_day: dict[date, list[SessionTemplate]] = {}
    for template in templates:
        for day in _weeks_dates(
            assignment.starts_on, assignment.period_weeks, template.days_of_week
        ):
            per_day.setdefault(day, []).append(template)

    planned: list[PlannedSession] = []
    seq = start_seq
    for day in sorted(per_day):
        # В пределах дня — по времени занятия, затем по номеру шаблона.
        entries = sorted(per_day[day], key=lambda row: (row.time_of_day, row.seq_no))
        for order, template in enumerate(entries, start=1):
            planned.append(
                PlannedSession(
                    assignment_id=assignment.id,
                    template_id=template.id,
                    patient_id=assignment.patient_id,
                    date=day,
                    order_in_day=order,
                    time_of_day=template.time_of_day,
                    seq_no=seq,
                    exercises=[
                        PlannedSessionExercise(
                            exercise_id=item.exercise_id,
                            sets=item.sets,
                            reps_per_set=item.reps_per_set,
                            order_in_session=item.order_in_session,
                        )
                        for item in template.exercises
                    ],
                )
            )
            seq += 1
    return planned


def _check_days(days: list[int]) -> None:
    """Валидация дней недели: 1..7 без повторов."""
    if not days or any(day < 1 or day > 7 for day in days):
        raise ValueError("days_of_week: ожидались числа 1..7")
    if len(set(days)) != len(days):
        raise ValueError("days_of_week: дни не должны повторяться")


def _templates_from_payload(payload: ProgramAssignIn) -> list[SessionTemplate]:
    """Несохранённые шаблоны из payload (без привязки к assignment)."""
    return [
        SessionTemplate(
            seq_no=item.seq_no,
            title=item.title,
            time_of_day=item.time_of_day,
            days_of_week=sorted(set(item.days_of_week)),
            exercises=[
                SessionTemplateExercise(
                    exercise_id=exercise.exercise_id,
                    sets=exercise.sets,
                    reps_per_set=exercise.reps_per_set,
                    order_in_session=exercise.order_in_session,
                )
                for exercise in item.exercises
            ],
        )
        for item in payload.templates
    ]


def assign_program(
    db: DbSession,
    patient: User,
    payload: ProgramAssignIn,
    author: User | None,
) -> ProgramAssignment:
    """Создаёт новую версию назначения и генерирует (или принимает) план."""
    for item in payload.templates:
        _check_days(item.days_of_week)

    previous = active_assignment(db, patient.id)
    if previous is not None:
        action = payload.future_action or "replace"
        if action == "replace":
            previous.ended_at = payload.starts_on - timedelta(days=1)
        elif action == "keep_until_period_end":
            previous.ended_at = previous.starts_on + timedelta(days=7 * previous.period_weeks - 1)

    assignment = ProgramAssignment(
        patient_id=patient.id,
        title=payload.title,
        period_weeks=payload.period_weeks,
        starts_on=payload.starts_on,
        created_by_id=author.id if author is not None else None,
        settings=payload.settings.model_dump(mode="json") if payload.settings else None,
    )
    db.add(assignment)
    db.flush()

    templates = _templates_from_payload(payload)
    for template in templates:
        template.assignment_id = assignment.id
        db.add(template)
    db.flush()

    if payload.planned_sessions:
        for item in payload.planned_sessions:
            db.add(
                PlannedSession(
                    assignment_id=assignment.id,
                    patient_id=patient.id,
                    date=item.date,
                    order_in_day=item.order_in_day,
                    time_of_day=item.time_of_day,
                    seq_no=item.seq_no,
                    note=item.note,
                    exercises=[
                        PlannedSessionExercise(
                            exercise_id=exercise.exercise_id,
                            sets=exercise.sets,
                            reps_per_set=exercise.reps_per_set,
                            order_in_session=exercise.order_in_session,
                        )
                        for exercise in item.exercises
                    ],
                )
            )
    else:
        for planned in generate_plan(assignment, templates, next_seq_no(db, patient.id)):
            db.add(planned)

    patient.program_assigned_at = assignment.starts_on
    db.commit()
    db.refresh(assignment)
    return assignment


def program_detail(db: DbSession, patient_id: uuid.UUID) -> ProgramDetailOut | None:
    """Текущее назначение с шаблонами, планом и историей версий."""
    assignment = active_assignment(db, patient_id)
    if assignment is None:
        return None
    return ProgramDetailOut(
        assignment=_assignment_out(assignment),
        templates=[_template_out(row) for row in assignment.templates],
        planned_sessions=[
            _planned_out(row)
            for row in sorted(
                assignment.planned_sessions, key=lambda item: (item.date, item.order_in_day)
            )
        ],
        history=[_assignment_out(row) for row in assignment_history(db, patient_id)],
    )


def _assignment_out(row: ProgramAssignment) -> ProgramAssignmentOut:
    return ProgramAssignmentOut(
        id=row.id,
        title=row.title,
        period_weeks=row.period_weeks,
        starts_on=row.starts_on,
        ended_at=row.ended_at,
        created_at=row.created_at.date() if row.created_at else None,
        installed_at=row.installed_at,
        settings=row.settings,
    )


def _template_out(row: SessionTemplate) -> SessionTemplateOut:
    return SessionTemplateOut(
        id=row.id,
        seq_no=row.seq_no,
        title=row.title,
        time_of_day=row.time_of_day,
        days_of_week=list(row.days_of_week or []),
        exercises=[
            SessionTemplateExerciseOut(
                exercise_id=item.exercise_id,
                sets=item.sets,
                reps_per_set=item.reps_per_set,
                order_in_session=item.order_in_session,
            )
            for item in row.exercises
        ],
    )


def _planned_out(row: PlannedSession) -> PlannedSessionOut:
    return PlannedSessionOut(
        id=row.id,
        date=row.date,
        order_in_day=row.order_in_day,
        time_of_day=row.time_of_day,
        seq_no=row.seq_no,
        note=row.note,
        exercises=[
            PlannedSessionExerciseOut(
                exercise_id=item.exercise_id,
                sets=item.sets,
                reps_per_set=item.reps_per_set,
                order_in_session=item.order_in_session,
            )
            for item in row.exercises
        ],
    )
