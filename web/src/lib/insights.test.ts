import { describe, expect, it } from 'vitest';
import type {
  Session,
  SessionSummary,
  TrainingProgram,
} from '../api/types';
import {
  correctnessVerdict,
  errorInsights,
  targetProgress,
  targetSummary,
} from './insights';

function makeSession(
  startedAt: string,
  ratio: number,
  summary: Partial<SessionSummary> = {},
): Session {
  return {
    id: `s-${startedAt}`,
    patient_id: 'p1',
    exercise_id: 'squat',
    started_at: startedAt,
    device: 'android',
    summary: {
      exercise_id: 'squat',
      total_reps: 10,
      correct_reps: Math.round(ratio * 10),
      correct_ratio: ratio,
      rom: {},
      technique_counts: {},
      tracking_lost_count: 0,
      tracked_ratio: 1,
      duration_ms: 60_000,
      summary_state: 'completed',
      ...summary,
    },
  };
}

describe('correctnessVerdict', () => {
  it('рост корректности', () => {
    const verdict = correctnessVerdict([
      makeSession('2026-10-01T10:00:00', 0.5),
      makeSession('2026-10-02T10:00:00', 0.5),
      makeSession('2026-10-03T10:00:00', 0.9),
      makeSession('2026-10-04T10:00:00', 0.9),
    ]);
    expect(verdict.trend).toBe('improving');
    expect(verdict.text).toContain('50 %');
    expect(verdict.text).toContain('90 %');
  });

  it('падение корректности', () => {
    const verdict = correctnessVerdict([
      makeSession('2026-10-04T10:00:00', 0.5),
      makeSession('2026-10-03T10:00:00', 0.5),
      makeSession('2026-10-02T10:00:00', 0.9),
      makeSession('2026-10-01T10:00:00', 0.9),
    ]);
    expect(verdict.trend).toBe('declining');
  });

  it('небольшое изменение — стабильно', () => {
    const verdict = correctnessVerdict([
      makeSession('2026-10-01T10:00:00', 0.7),
      makeSession('2026-10-02T10:00:00', 0.72),
    ]);
    expect(verdict.trend).toBe('stable');
  });

  it('без данных или одной сессии — unknown', () => {
    expect(correctnessVerdict([]).trend).toBe('unknown');
    expect(
      correctnessVerdict([makeSession('2026-10-01T10:00:00', 0.8)]).trend,
    ).toBe('unknown');
  });

  it('сессии с null-корректностью не участвуют', () => {
    const withNull = makeSession('2026-10-05T10:00:00', 0.5, {
      correct_ratio: null,
    });
    const verdict = correctnessVerdict([
      makeSession('2026-10-01T10:00:00', 0.5),
      withNull,
      makeSession('2026-10-02T10:00:00', 0.9),
    ]);
    expect(verdict.trend).toBe('improving');
  });
});

describe('errorInsights', () => {
  it('считает долю замечаний от повторов упражнения', () => {
    const sessions = [
      makeSession('2026-10-01T10:00:00', 0.8, { technique_counts: { torso: 1 } }),
      makeSession('2026-10-02T10:00:00', 0.8),
    ];
    const insights = errorInsights(sessions);
    const depth = insights.find((row) => row.promptKey === 'depth');
    const torso = insights.find((row) => row.promptKey === 'torso');

    // 2 некорректных повтора в каждой сессии → 4 из 20 повторов.
    expect(depth?.count).toBe(4);
    expect(depth?.totalReps).toBe(20);
    expect(depth?.share).toBeCloseTo(0.2);
    expect(depth?.intensity).toBe('заметно');
    expect(torso?.share).toBeCloseTo(0.05);
    expect(torso?.intensity).toBe('редко');
  });

  it('без замечаний — пустой список', () => {
    expect(errorInsights([makeSession('2026-10-01T10:00:00', 1)])).toEqual([]);
  });
});

describe('targetProgress / targetSummary', () => {
  const program: TrainingProgram = {
    id: 'prg',
    title: 'Программа',
    assigned_at: '2026-10-01',
    period_weeks: 4,
    exercises: [
      { exercise_id: 'squat', sessions_per_week: 3, target_reps: 10 },
      { exercise_id: 'knee_flexion', sessions_per_week: 2, target_reps: 8 },
    ],
  };

  it('берёт последнюю сессию по упражнению и сравнивает с целью', () => {
    const rows = targetProgress(
      [
        makeSession('2026-10-01T10:00:00', 1, {
          correct_reps: 10,
        }),
        makeSession('2026-10-03T10:00:00', 0.8, { correct_reps: 8 }),
      ],
      program,
    );
    const squat = rows.find((row) => row.exerciseId === 'squat');
    expect(squat?.actual).toBe(8);
    expect(squat?.target).toBe(10);
    expect(squat?.reached).toBe(false);
    expect(squat?.label).toBe('8 / 10 повторов');

    const knee = rows.find((row) => row.exerciseId === 'knee_flexion');
    expect(knee?.actual).toBe(0);
    expect(knee?.reached).toBe(false);
  });

  it('сводка считает достигнутые цели', () => {
    const rows = targetProgress(
      [makeSession('2026-10-03T10:00:00', 1, { correct_reps: 10 })],
      program,
    );
    expect(targetSummary(rows)).toEqual({ reached: 1, total: 2 });
  });

  it('без программы — пусто', () => {
    expect(targetProgress([], null)).toEqual([]);
  });
});
