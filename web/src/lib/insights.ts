// Выводы для врача и пациента: вердикт по динамике, контекст замечаний,
// сравнение «факт / цель». Чистые функции — покрыты тестами.

import type { ExerciseId, Session, TrainingProgram } from '../api/types';
import { topErrors, type ErrorCount } from './aggregates';
import { formatPercent } from './format';

export type Trend = 'improving' | 'stable' | 'declining' | 'unknown';

export interface Verdict {
  trend: Trend;
  /** Короткая строка-вывод для шапки обзора. */
  text: string;
  /** Пояснение: откуда взят вывод. */
  detail: string;
}

/** Минимальное изменение доли корректности, чтобы говорить о тренде. */
export const TREND_DELTA = 0.1;
/** Сколько последних сессий сравниваем. */
export const TREND_WINDOW = 3;

/**
 * Вердикт по динамике корректности: сравниваем среднюю по первым и
 * последним сессиям окна. Так один «провал» не переворачивает вывод.
 */
export function correctnessVerdict(
  sessions: Session[],
  window = TREND_WINDOW,
): Verdict {
  const ratios = sessions
    .filter((session) => session.summary.correct_ratio !== null)
    .sort((a, b) => a.started_at.localeCompare(b.started_at))
    .map((session) => session.summary.correct_ratio as number);

  if (ratios.length < 2) {
    return {
      trend: 'unknown',
      text: 'Недостаточно данных для выводов',
      detail:
        ratios.length === 0
          ? 'Нет ни одной сессии с корректными повторами'
          : 'Нужно минимум две сессии, чтобы увидеть динамику',
    };
  }

  const take = Math.min(window, Math.floor(ratios.length / 2));
  const head = ratios.slice(0, take);
  const tail = ratios.slice(-take);
  const avg = (values: number[]) =>
    values.reduce((acc, value) => acc + value, 0) / values.length;

  const before = avg(head);
  const after = avg(tail);
  const delta = after - before;
  const fromPct = formatPercent(before);
  const toPct = formatPercent(after);

  if (delta >= TREND_DELTA) {
    return {
      trend: 'improving',
      text: `Корректность растёт: ${fromPct} → ${toPct}`,
      detail: `Средняя по ${take} первым сессиям против ${take} последних`,
    };
  }
  if (delta <= -TREND_DELTA) {
    return {
      trend: 'declining',
      text: `Корректность падает: ${fromPct} → ${toPct}`,
      detail: 'Стоит разобрать технику и, возможно, снизить нагрузку',
    };
  }
  return {
    trend: 'stable',
    text: `Корректность стабильна: ${fromPct} → ${toPct}`,
    detail: 'Заметных изменений за последние сессии нет',
  };
}

export interface ErrorInsight {
  exerciseId: ErrorCount['exerciseId'];
  promptKey: string;
  count: number;
  /** Всего повторов по этому упражнению за историю. */
  totalReps: number;
  /** Доля замечаний от всех повторов упражнения, 0..1. */
  share: number;
  /** Насколько часто замечание встречается: для подписи. */
  intensity: 'часто' | 'заметно' | 'редко';
}

/**
 * Контекст частых замечаний: доля от всех повторов упражнения и
 * грубая оценка интенсивности. Без этого «18» в списке ничего не значит.
 *
 * Ключи подсказок берутся из `topErrors` — та же агрегация, что и в
 * списке замечаний, поэтому подписи совпадают.
 */
export function errorInsights(sessions: Session[]): ErrorInsight[] {
  const repsByExercise = new Map<string, number>();
  for (const session of sessions) {
    repsByExercise.set(
      session.exercise_id,
      (repsByExercise.get(session.exercise_id) ?? 0) +
        session.summary.total_reps,
    );
  }

  return topErrors(sessions).map((row) => {
    const totalReps = repsByExercise.get(row.exerciseId) ?? 0;
    const share = totalReps > 0 ? Math.min(1, row.count / totalReps) : 0;
    const intensity: ErrorInsight['intensity'] =
      share >= 0.5 ? 'часто' : share >= 0.2 ? 'заметно' : 'редко';
    return { ...row, totalReps, share, intensity };
  });
}

export interface TargetProgress {
  exerciseId: ExerciseId;
  /** Целевые повторы за сессию по программе. */
  target: number;
  /** Сколько было в последней сессии по этому упражнению. */
  actual: number;
  /** Достигнута ли цель. */
  reached: boolean;
  /** Подпись «8 / 10 повторов». */
  label: string;
}

/**
 * Факт / цель по упражнению: сколько целевых повторов за сессию задано
 * программой и сколько выполнено в последний раз.
 */
export function targetProgress(
  sessions: Session[],
  program: TrainingProgram | null,
): TargetProgress[] {
  if (!program) return [];
  return program.exercises.map((exercise) => {
    const own = sessions
      .filter((session) => session.exercise_id === exercise.exercise_id)
      .sort((a, b) => b.started_at.localeCompare(a.started_at));
    const actual = own[0]?.summary.correct_reps ?? 0;
    return {
      exerciseId: exercise.exercise_id,
      target: exercise.target_reps,
      actual,
      reached: actual >= exercise.target_reps,
      label: `${actual} / ${exercise.target_reps} повторов`,
    };
  });
}

/** Сколько целей достигнуто из общего числа. */
export function targetSummary(rows: TargetProgress[]) {
  const reached = rows.filter((row) => row.reached).length;
  return { reached, total: rows.length };
}
