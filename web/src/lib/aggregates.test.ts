import { describe, expect, it } from 'vitest';
import type { Patient, Session } from '../api/types';
import {
  patientOverview,
  programCompletion,
  repsByDay,
  romBySession,
  sessionTotals,
  topErrors,
} from './aggregates';

function makeSession(overrides: Partial<Session>): Session {
  return {
    id: `s-${Math.random().toString(36).slice(2, 8)}`,
    patient_id: 'p1',
    exercise_id: 'squat',
    started_at: '2026-09-20T10:00:00',
    device: 'android',
    summary: {
      exercise_id: 'squat',
      total_reps: 6,
      correct_reps: 4,
      correct_ratio: 0.667,
      rom: { knee_angle_min: [85, 92, 88, 95, 102, 84] },
      technique_counts: { torso: 1 },
      tracking_lost_count: 0,
      tracked_ratio: 0.98,
      duration_ms: 90_000,
      summary_state: 'completed',
    },
    ...overrides,
  };
}

const NOW = new Date('2026-09-24T12:00:00');

describe('sessionTotals', () => {
  it('суммирует повторы и считает корректность', () => {
    const totals = sessionTotals([
      makeSession({}),
      makeSession({
        summary: {
          ...makeSession({}).summary,
          total_reps: 4,
          correct_reps: 4,
        },
      }),
    ]);
    expect(totals.total_reps).toBe(10);
    expect(totals.correct_reps).toBe(8);
    expect(totals.correct_ratio).toBeCloseTo(0.8);
    expect(totals.sessions).toBe(2);
    expect(totals.avg_tracked_ratio).toBeCloseTo(0.98);
  });

  it('без сессий даёт null-агрегаты', () => {
    const totals = sessionTotals([]);
    expect(totals.correct_ratio).toBeNull();
    expect(totals.avg_tracked_ratio).toBeNull();
  });
});

describe('programCompletion', () => {
  const patient = (assignedAt: string): Patient => ({
    id: 'p1',
    full_name: 'Тест Тестов',
    birth_year: 1990,
    program: {
      id: 'prg',
      title: 'Программа',
      assigned_at: assignedAt,
      period_weeks: 4,
      exercises: [
        { exercise_id: 'squat', sessions_per_week: 2, target_reps: 10 },
      ],
    },
  });

  it('план растёт по неделям и ограничен периодом', () => {
    // 10 дней = 2 недели → план 4 сессии; сделано 3 → 75 %
    const sessions = [
      makeSession({ started_at: '2026-09-16T09:00:00' }),
      makeSession({ started_at: '2026-09-18T09:00:00' }),
      makeSession({ started_at: '2026-09-21T09:00:00' }),
    ];
    const result = programCompletion(patient('2026-09-14'), sessions, NOW);
    expect(result).toEqual({ ratio: 0.75, done: 3, planned: 4 });
  });

  it('перевыполнение ограничено 100 %', () => {
    const sessions = Array.from({ length: 6 }, (_, i) =>
      makeSession({ started_at: `2026-09-1${i + 4}T09:00:00` }),
    );
    const result = programCompletion(patient('2026-09-14'), sessions, NOW);
    expect(result!.ratio).toBe(1);
  });

  it('сессии до назначения программы не считаются', () => {
    const sessions = [makeSession({ started_at: '2026-09-01T09:00:00' })];
    const result = programCompletion(patient('2026-09-14'), sessions, NOW);
    expect(result!.done).toBe(0);
    expect(result!.ratio).toBe(0);
  });

  it('без программы — null', () => {
    const bare: Patient = { id: 'p1', full_name: 'X', birth_year: 1990, program: null };
    expect(programCompletion(bare, [], NOW)).toBeNull();
  });
});

describe('repsByDay', () => {
  it('заполняет пустые дни нулями', () => {
    const data = repsByDay(
      [makeSession({ started_at: '2026-09-24T08:00:00' })],
      3,
      NOW,
    );
    expect(data).toHaveLength(3);
    expect(data[0].day).toBe('2026-09-22');
    expect(data[2].correct).toBe(4);
    expect(data[2].incorrect).toBe(2);
    expect(data[0].correct).toBe(0);
  });

  it('суммирует несколько сессий одного дня', () => {
    const data = repsByDay(
      [
        makeSession({ started_at: '2026-09-24T08:00:00' }),
        makeSession({ started_at: '2026-09-24T19:00:00' }),
      ],
      1,
      NOW,
    );
    expect(data[0].correct).toBe(8);
    expect(data[0].incorrect).toBe(4);
  });
});

describe('romBySession', () => {
  it('берёт лучшее (минимальное) значение по повторам сессии', () => {
    const points = romBySession(
      [
        makeSession({ started_at: '2026-09-20T10:00:00' }),
        makeSession({
          started_at: '2026-09-22T10:00:00',
          summary: {
            ...makeSession({}).summary,
            rom: { knee_angle_min: [100, 96, 98] },
          },
        }),
      ],
      'squat',
    );
    expect(points).toHaveLength(2);
    expect(points[0].value).toBe(84); // 2026-09-20
    expect(points[1].value).toBe(96);
  });

  it('для отведения плеча лучший — максимум', () => {
    const shoulder = makeSession({
      exercise_id: 'shoulder_abduction',
      started_at: '2026-09-20T10:00:00',
      summary: {
        exercise_id: 'shoulder_abduction',
        total_reps: 2,
        correct_reps: 2,
        correct_ratio: 1,
        rom: { arm_torso_angle_max: [95, 88] },
        technique_counts: {},
        tracking_lost_count: 0,
        tracked_ratio: 1,
        duration_ms: 60_000,
        summary_state: 'completed',
      },
    });
    expect(romBySession([shoulder], 'shoulder_abduction')[0].value).toBe(95);
  });
});

describe('topErrors', () => {
  it('объединяет события техники и некорректные повторы', () => {
    const errors = topErrors([
      makeSession({}), // техника torso: 1, некорректных 2 → depth: 2
      makeSession({
        exercise_id: 'shoulder_abduction',
        summary: {
          ...makeSession({}).summary,
          exercise_id: 'shoulder_abduction',
          technique_counts: { torso: 3 },
          total_reps: 6,
          correct_reps: 6,
        },
      }),
    ]);
    const byKey = Object.fromEntries(
      errors.map((e) => [`${e.exerciseId}:${e.promptKey}`, e.count]),
    );
    expect(byKey['squat:torso']).toBe(1);
    expect(byKey['squat:depth']).toBe(2);
    expect(byKey['shoulder_abduction:torso']).toBe(3);
  });
});

describe('patientOverview', () => {
  it('фильтрует сессии пациента и находит последнюю', () => {
    const patient: Patient = {
      id: 'p1',
      full_name: 'А',
      birth_year: 1990,
      program: null,
    };
    const other = makeSession({
      patient_id: 'p2',
      started_at: '2026-09-24T10:00:00',
    });
    const mine = makeSession({ started_at: '2026-09-23T10:00:00' });
    const overview = patientOverview(patient, [mine, other], NOW);
    expect(overview.last_session?.id).toBe(mine.id);
    expect(overview.totals.sessions).toBe(1);
    expect(overview.program_completion).toBeNull();
  });
});
