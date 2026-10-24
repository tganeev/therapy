// Сборка «занятий» (сессий дня) из плана и фактических сессий.
//
// Модель данных: одна фактическая сессия = одно упражнение (как в движке и
// demo.json). «Занятие» (форма 10, 11, 12) — это плановое занятие, к которому
// привязаны фактические сессии по упражнениям. Привязка: сначала по дате и
// упражнению, затем — к ближайшему незаполненному слоту плана по этому
// упражнению, чтобы редкие сдвиги по дням не превращали всё в «пропуски».

import type {
  DayStatus,
  Patient,
  PlannedSession,
  Session,
  WorkoutExerciseFact,
  WorkoutView,
} from '../api/types';
import { currentTimeHms, daysBetween, isoDay, startOfDay } from './format';
import { makePlannedSession, renumberPlan } from './calendar';

/** Даты занятий внутри недели для N тренировок (пн=1). */
export function weekdayPattern(perWeek: number): number[] {
  switch (perWeek) {
    case 1:
      return [3];
    case 2:
      return [2, 5];
    case 3:
      return [1, 3, 5];
    case 4:
      return [1, 2, 4, 6];
    case 5:
      return [1, 2, 3, 4, 5];
    case 6:
      return [1, 2, 3, 4, 5, 6];
    case 7:
      return [1, 2, 3, 4, 5, 6, 7];
    default:
      return [1, 3, 5];
  }
}

/**
 * Синтетический план по программе пациента: `period_weeks` недель от
 * `assigned_at`, число тренировок в неделю — максимум по упражнениям.
 * Нужен для демо-пациентов, у которых есть только `program` без явных дат.
 */
export function planFromProgram(patient: Patient): PlannedSession[] {
  const program = patient.program;
  if (!program || program.exercises.length === 0) return [];

  const perWeek = Math.max(
    1,
    ...program.exercises.map((exercise) => exercise.sessions_per_week),
  );
  const weekdays = weekdayPattern(perWeek);
  const start = startOfDay(new Date(`${program.assigned_at}T00:00:00`));
  const planned: PlannedSession[] = [];

  for (let week = 0; week < program.period_weeks; week += 1) {
    for (let offset = 0; offset < 7; offset += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + week * 7 + offset);
      const weekday = ((d.getDay() + 6) % 7) + 1;
      if (!weekdays.includes(weekday)) continue;
      const date = isoDay(d);
      planned.push(
        makePlannedSession(
          patient.id,
          date,
          planned.filter((s) => s.date === date).length + 1,
          planned.length + 1,
          'Тренировка',
        ),
      );
    }
  }

  // Каждое занятие содержит все упражнения программы.
  const exercises = program.exercises.map((exercise, index) => ({
    exercise_id: exercise.exercise_id,
    sets: 1,
    reps_per_set: exercise.target_reps,
    order_in_session: index + 1,
  }));
  return renumberPlan(planned.map((session) => ({ ...session, exercises })));
}

/** Ключ «дата|упражнение». */
function slotKey(date: string, exerciseId: string): string {
  return `${date}|${exerciseId}`;
}

/** Фактические сессии, сгруппированные по «дата|упражнение». */
function groupBySlot(sessions: Session[]): Map<string, Session[]> {
  const map = new Map<string, Session[]>();
  for (const session of sessions) {
    const date = isoDay(startOfDay(new Date(session.started_at)));
    const key = slotKey(date, session.exercise_id);
    const list = map.get(key) ?? [];
    list.push(session);
    map.set(key, list);
  }
  return map;
}

/**
 * Привязывает фактические сессии к слотам плана.
 * Возвращает отображение «id занятия + индекс упражнения» → сессия.
 */
function attachSessions(
  planned: PlannedSession[],
  sessions: Session[],
): Map<string, Session> {
  const bySlot = groupBySlot(sessions);
  const attached = new Map<string, Session>();

  // Слоты плана по упражнению в хронологическом порядке.
  const slotsByExercise = new Map<string, { plannedId: string; index: number; date: string }[]>();
  for (const session of planned) {
    session.exercises.forEach((exercise, index) => {
      const list = slotsByExercise.get(exercise.exercise_id) ?? [];
      list.push({ plannedId: session.id, index, date: session.date });
      slotsByExercise.set(exercise.exercise_id, list);
    });
  }
  for (const list of slotsByExercise.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  // Сначала точные совпадения по дате.
  for (const [key, list] of bySlot) {
    const [date, exerciseId] = key.split('|');
    for (const session of list) {
      const slots = slotsByExercise.get(exerciseId) ?? [];
      const slot = slots.find(
        (item) => item.date === date && !attached.has(`${item.plannedId}|${item.index}`),
      );
      if (slot) {
        attached.set(`${slot.plannedId}|${slot.index}`, session);
      }
    }
  }

  // Затем — «хвосты»: сессия сдвинулась по дню, но упражнение совпадает.
  // Привязываем только к близким датам (±3 дня), иначе факт «уедет»
  // на чужое занятие; такие сессии становятся внеплановыми.
  const CLOSE_DAYS = 3;
  for (const [, list] of bySlot) {
    for (const session of list) {
      if ([...attached.values()].includes(session)) continue;
      const sessionDate = isoDay(startOfDay(new Date(session.started_at)));
      const slots = slotsByExercise.get(session.exercise_id) ?? [];
      const candidates = slots
        .filter((item) => !attached.has(`${item.plannedId}|${item.index}`))
        .map((item) => ({
          item,
          distance: Math.abs(daysBetween(item.date, sessionDate)),
        }))
        .filter((row) => row.distance <= CLOSE_DAYS)
        .sort((a, b) => a.distance - b.distance);
      const best = candidates[0];
      if (best) {
        attached.set(`${best.item.plannedId}|${best.item.index}`, session);
      }
    }
  }

  return attached;
}

/** Факт по упражнению занятия. */
function exerciseFact(
  exerciseId: PlannedSession['exercises'][number]['exercise_id'],
  plannedReps: number,
  session: Session | undefined,
): WorkoutExerciseFact {
  return {
    exercise_id: exerciseId,
    planned_reps: plannedReps,
    actual_reps: session?.summary.total_reps ?? 0,
    correct_reps: session?.summary.correct_reps ?? 0,
    session_id: session?.id ?? null,
    has_session: Boolean(session),
    correct_ratio: session?.summary.correct_ratio ?? null,
    duration_ms: session?.summary.duration_ms ?? 0,
    tracking_lost_count: session?.summary.tracking_lost_count ?? 0,
  };
}

/**
 * Статус занятия относительно даты и времени «сейчас».
 *
 * Сегодняшняя тренировка, время которой ещё не наступило (и по которой
 * нет факта), — «впереди», а не «пропуск»: иначе вечернее занятие уже
 * утром висело в «Прошедших» как невыполненное.
 */
function workoutStatus(
  session: PlannedSession,
  exercises: WorkoutExerciseFact[],
  today: string,
  nowTime: string,
): DayStatus {
  if (session.date > today) return 'future';
  const done = exercises.filter((item) => item.has_session).length;
  if (done === 0) {
    if (session.date === today && session.time_of_day > nowTime) {
      return 'future';
    }
    return 'missed';
  }
  if (done < exercises.length) return 'partial';
  return 'done';
}

/** Собирает занятия из плана и фактических сессий. */
export function buildWorkouts(
  planned: PlannedSession[],
  sessions: Session[],
  today: string = isoDay(new Date()),
  nowTime: string = currentTimeHms(),
): WorkoutView[] {
  const attached = attachSessions(planned, sessions);
  const used = new Set([...attached.values()].map((session) => session.id));

  const workouts: WorkoutView[] = planned.map((session) => {
    const exercises = session.exercises.map((exercise, index) =>
      exerciseFact(
        exercise.exercise_id,
        exercise.sets * exercise.reps_per_set,
        attached.get(`${session.id}|${index}`),
      ),
    );
    const plannedReps = exercises.reduce((acc, item) => acc + item.planned_reps, 0);
    const actualReps = exercises.reduce((acc, item) => acc + item.actual_reps, 0);
    const correctReps = exercises.reduce((acc, item) => acc + item.correct_reps, 0);
    const duration = exercises.reduce((acc, item) => acc + item.duration_ms, 0);
    const withSessions = exercises.filter((item) => item.has_session);
    return {
      planned_id: session.id,
      date: session.date,
      time_of_day: session.time_of_day,
      title: session.title ?? `Сессия ${session.seq_no}`,
      seq_no: session.seq_no,
      status: workoutStatus(session, exercises, today, nowTime),
      exercises,
      planned_reps: plannedReps,
      actual_reps: actualReps,
      correct_reps: correctReps,
      duration_ms: duration,
      correct_ratio: actualReps > 0 ? correctReps / actualReps : null,
      session_ids: withSessions
        .map((item) => item.session_id)
        .filter((id): id is string => id !== null),
    };
  });

  // Внеплановые фактические сессии — отдельными занятиями, чтобы пациент
  // видел все свои тренировки (форма 11: «N тренировок суммарно»).
  const extra = sessions
    .filter((session) => !used.has(session.id))
    .sort((a, b) => a.started_at.localeCompare(b.started_at));
  for (const session of extra) {
    const date = isoDay(startOfDay(new Date(session.started_at)));
    const time = new Date(session.started_at).toTimeString().slice(0, 8);
    const fact = exerciseFact(
      session.exercise_id,
      session.summary.total_reps,
      session,
    );
    workouts.push({
      planned_id: `actual-${session.id}`,
      date,
      time_of_day: time,
      title: 'Внеплановое занятие',
      seq_no: 0,
      status: 'done',
      exercises: [fact],
      planned_reps: fact.planned_reps,
      actual_reps: fact.actual_reps,
      correct_reps: fact.correct_reps,
      duration_ms: fact.duration_ms,
      correct_ratio: fact.correct_ratio,
      session_ids: [session.id],
    });
  }

  return workouts.sort(
    (a, b) => a.date.localeCompare(b.date) || a.time_of_day.localeCompare(b.time_of_day),
  );
}

/** Итог по занятиям для плиток «Всего тренировок / минут». */
export function workoutTotals(workouts: WorkoutView[]) {
  const done = workouts.filter((workout) => workout.status === 'done');
  return {
    total: workouts.length,
    done: done.length,
    minutes: Math.round(
      done.reduce((acc, workout) => acc + workout.duration_ms, 0) / 60_000,
    ),
    reps: done.reduce((acc, workout) => acc + workout.actual_reps, 0),
  };
}

/** Средняя длительность цикла (повтора) по сессии, мс. */
export function avgCycleMs(session: Session): number | null {
  const total = session.summary.duration_ms;
  const reps = session.summary.total_reps;
  if (!total || !reps) return null;
  return total / reps;
}
// ---------------------------------------------------------------- расписание

/** Строка обзорного расписания врача: занятие одного пациента. */
export interface ScheduleRow {
  patient_id: string;
  patient_name: string;
  planned_id: string;
  date: string;
  time_of_day: string;
  title: string;
  status: DayStatus;
  planned_reps: number;
  actual_reps: number;
  correct_ratio: number | null;
}

/** Пациент + его занятия (результат api.workouts). */
export interface PatientWorkouts {
  patient_id: string;
  patient_name: string;
  workouts: WorkoutView[];
}

/**
 * Сводное расписание по всем пациентам (форма «Расписание» у врача).
 *
 * `from`/`to` — необязательные ISO-границы (включительно). Если не заданы,
 * возвращаются все занятия. Сортировка: дата → время → ФИО.
 */
export function buildScheduleOverview(
  entries: PatientWorkouts[],
  options: { from?: string; to?: string; onlyMissed?: boolean } = {},
): ScheduleRow[] {
  const { from, to, onlyMissed } = options;
  const rows: ScheduleRow[] = [];

  for (const entry of entries) {
    for (const workout of entry.workouts) {
      if (from && workout.date < from) continue;
      if (to && workout.date > to) continue;
      if (onlyMissed && workout.status !== 'missed') continue;
      rows.push({
        patient_id: entry.patient_id,
        patient_name: entry.patient_name,
        planned_id: workout.planned_id,
        date: workout.date,
        time_of_day: workout.time_of_day,
        title: workout.title,
        status: workout.status,
        planned_reps: workout.planned_reps,
        actual_reps: workout.actual_reps,
        correct_ratio: workout.correct_ratio,
      });
    }
  }

  return rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.time_of_day.localeCompare(b.time_of_day) ||
      a.patient_name.localeCompare(b.patient_name),
  );
}

/** Понедельник недели, в которую попадает дата. */
export function weekStart(date: string, offsetWeeks = 0): string {
  const d = startOfDay(new Date(`${date}T00:00:00`));
  const isoWeekday = ((d.getDay() + 6) % 7) + 1;
  d.setDate(d.getDate() - (isoWeekday - 1) + offsetWeeks * 7);
  return isoDay(d);
}

/** Границы недели (пн–вс), в которую попадает дата. */
export function weekBounds(date: string): { from: string; to: string } {
  const from = weekStart(date);
  const toDate = startOfDay(new Date(`${from}T00:00:00`));
  toDate.setDate(toDate.getDate() + 6);
  return { from, to: isoDay(toDate) };
}

/** Счётчики по статусам для сводки. */
export function scheduleCounts(rows: ScheduleRow[]) {
  return {
    total: rows.length,
    done: rows.filter((row) => row.status === 'done').length,
    partial: rows.filter((row) => row.status === 'partial').length,
    missed: rows.filter((row) => row.status === 'missed').length,
    future: rows.filter((row) => row.status === 'future').length,
  };
}
