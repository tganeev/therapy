// Агрегация данных сессий для списка пациентов, графиков и итогов.
// Демо-адаптер использует те же функции, которыми считает live-бэкенд, —
// одна и та же математика на обоих контурах.

import type {
  ExerciseId,
  Patient,
  PatientOverview,
  Session,
} from '../api/types';
import { daysBetween, isoDay, startOfDay } from './format';
import {
  EXERCISE_CONFIGS,
  EXERCISE_IDS,
  bestMetricValue,
  primaryMetric,
} from './exercises';

/** Итоги по набору сессий (за всю историю пациента). */
export function sessionTotals(sessions: Session[]) {
  const totalReps = sessions.reduce((acc, s) => acc + s.summary.total_reps, 0);
  const correctReps = sessions.reduce(
    (acc, s) => acc + s.summary.correct_reps,
    0,
  );
  const tracked = sessions
    .map((s) => s.summary.tracked_ratio)
    .filter((v): v is number => v !== null);
  return {
    sessions: sessions.length,
    total_reps: totalReps,
    correct_reps: correctReps,
    correct_ratio: totalReps > 0 ? correctReps / totalReps : null,
    avg_tracked_ratio: tracked.length
      ? tracked.reduce((a, b) => a + b, 0) / tracked.length
      : null,
  };
}

/** Выполнение программы на дату now: [0..1] или null, если программы нет.
 *  Плановые сессии растут от даты назначения (пропорционально прошедшим
 *  неделям, не больше полной программы); фактические — сессии с момента
 *  назначения. */
export function programCompletion(
  patient: Patient,
  sessions: Session[],
  now = new Date(),
): { ratio: number; done: number; planned: number } | null {
  const program = patient.program;
  if (!program || program.exercises.length === 0) return null;

  const elapsedDays = Math.max(0, daysBetween(program.assigned_at, isoDay(now)));
  const elapsedWeeks = Math.min(
    Math.ceil(elapsedDays / 7),
    program.period_weeks,
  );
  let done = 0;
  let planned = 0;
  for (const exercise of program.exercises) {
    const exerciseSessions = sessions.filter(
      (s) =>
        s.exercise_id === exercise.exercise_id &&
        daysBetween(program.assigned_at, isoDay(startOfDay(new Date(s.started_at)))) >=
          0,
    ).length;
    done += exerciseSessions;
    planned += exercise.sessions_per_week * elapsedWeeks;
  }
  if (planned === 0) return null;
  return { ratio: Math.min(1, done / planned), done, planned };
}

/** Строка списка пациентов: агрегаты + последняя сессия. */
export function patientOverview(
  patient: Patient,
  allSessions: Session[],
  now = new Date(),
): PatientOverview {
  const sessions = allSessions
    .filter((s) => s.patient_id === patient.id)
    .sort((a, b) => b.started_at.localeCompare(a.started_at));
  return {
    patient,
    last_session: sessions[0] ?? null,
    totals: sessionTotals(sessions),
    program_completion: programCompletion(patient, sessions, now)?.ratio ?? null,
  };
}

export interface DayReps {
  /** YYYY-MM-DD (для ключа/сортировки). */
  day: string;
  /** Подпись оси: «дд.ММ». */
  label: string;
  correct: number;
  incorrect: number;
}

/** Корректные/некорректные повторы по дням за последние days дней,
 *  включая пустые дни (видно пропуски занятий). */
export function repsByDay(sessions: Session[], days = 14, now = new Date()): DayReps[] {
  const byDay = new Map<string, DayReps>();
  const today = startOfDay(now);
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86_400_000);
    const day = isoDay(d);
    byDay.set(day, {
      day,
      label: d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }),
      correct: 0,
      incorrect: 0,
    });
  }
  for (const session of sessions) {
    const day = isoDay(startOfDay(new Date(session.started_at)));
    const bucket = byDay.get(day);
    if (!bucket) continue;
    bucket.correct += session.summary.correct_reps;
    bucket.incorrect +=
      session.summary.total_reps - session.summary.correct_reps;
  }
  return [...byDay.values()];
}

export interface RomPoint {
  sessionId: string;
  /** Дата сессии (сортировка по времени). */
  startedAt: string;
  label: string;
  /** Лучшее значение метрики по повторам сессии. */
  value: number | null;
  /** Значения по повторам (для тултипа). */
  perRep: number[];
  correctRatio: number | null;
}

/** ROM по сессиям одного упражнения: лучшее значение первичной метрики
 *  (минимум для «меньше — лучше» и наоборот) в хронологическом порядке. */
export function romBySession(sessions: Session[], exerciseId: ExerciseId): RomPoint[] {
  const metric = primaryMetric(exerciseId);
  return sessions
    .filter((s) => s.exercise_id === exerciseId)
    .sort((a, b) => a.started_at.localeCompare(b.started_at))
    .map((s) => {
      const perRep = s.summary.rom[metric.key] ?? [];
      return {
        sessionId: s.id,
        startedAt: s.started_at,
        label: new Date(s.started_at).toLocaleDateString('ru-RU', {
          day: '2-digit',
          month: '2-digit',
        }),
        value: bestMetricValue(perRep, metric.better),
        perRep,
        correctRatio: s.summary.correct_ratio,
      };
    });
}

export interface ErrorCount {
  exerciseId: ExerciseId;
  promptKey: string;
  count: number;
}

/** Частые замечания: события техники + подсказки некорректных повторов
 *  (ключ — из rep_quality.on_incorrect конфига упражнения), суммарно.
 *  Агрегируем по паре (упражнение, ключ): тексты подсказок в разных
 *  упражнениях различаются. */
export function topErrors(sessions: Session[]): ErrorCount[] {
  const counts = new Map<string, ErrorCount>();
  const add = (exerciseId: ExerciseId, promptKey: string, n: number) => {
    const key = `${exerciseId}|${promptKey}`;
    const existing = counts.get(key);
    if (existing) existing.count += n;
    else counts.set(key, { exerciseId, promptKey, count: n });
  };
  for (const session of sessions) {
    for (const [key, n] of Object.entries(session.summary.technique_counts)) {
      add(session.exercise_id, key, n);
    }
    const incorrect = session.summary.total_reps - session.summary.correct_reps;
    if (incorrect > 0) {
      const key =
        EXERCISE_CONFIGS[session.exercise_id].rep_quality.on_incorrect.prompt;
      add(session.exercise_id, key, incorrect);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

/** Упражнения, по которым есть хоть одна сессия. */
export function exercisesWithSessions(sessions: Session[]): ExerciseId[] {
  return EXERCISE_IDS.filter((id) =>
    sessions.some((s) => s.exercise_id === id),
  );
}
