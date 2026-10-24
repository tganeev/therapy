import { describe, expect, it } from 'vitest';
import type { Patient, PlannedSession, Session } from '../api/types';
import {
  avgCycleMs,
  buildWorkouts,
  planFromProgram,
  weekdayPattern,
  workoutTotals,
} from './workouts';

function planned(overrides: Partial<PlannedSession> = {}): PlannedSession {
  return {
    id: 'ps-1',
    date: '2026-10-19',
    order_in_day: 1,
    time_of_day: '08:00:00',
    seq_no: 1,
    note: null,
    title: 'Тренировка',
    exercises: [
      { exercise_id: 'squat', sets: 1, reps_per_set: 10, order_in_session: 1 },
    ],
    ...overrides,
  };
}

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: 's-1',
    patient_id: 'p1',
    exercise_id: 'squat',
    started_at: '2026-10-19T08:05:00',
    device: 'android',
    summary: {
      exercise_id: 'squat',
      total_reps: 10,
      correct_reps: 8,
      correct_ratio: 0.8,
      rom: {},
      technique_counts: {},
      tracking_lost_count: 0,
      tracked_ratio: 1,
      duration_ms: 120_000,
      summary_state: 'completed',
    },
    ...overrides,
  };
}

describe('weekdayPattern', () => {
  it('подбирает дни под число тренировок', () => {
    expect(weekdayPattern(3)).toEqual([1, 3, 5]);
    expect(weekdayPattern(2)).toEqual([2, 5]);
    expect(weekdayPattern(1)).toEqual([3]);
    expect(weekdayPattern(9)).toEqual([1, 3, 5]);
  });
});

describe('planFromProgram', () => {
  const patient: Patient = {
    id: 'p1',
    full_name: 'Тест',
    birth_year: 1990,
    program: {
      id: 'prg',
      title: 'Программа',
      assigned_at: '2026-10-19',
      period_weeks: 2,
      exercises: [
        { exercise_id: 'squat', sessions_per_week: 2, target_reps: 10 },
      ],
    },
  };

  it('разворачивает 2 недели × 2 тренировки', () => {
    const plan = planFromProgram(patient);
    expect(plan).toHaveLength(4);
    expect(plan[0].exercises[0].reps_per_set).toBe(10);
  });

  it('без программы — пустой план', () => {
    expect(planFromProgram({ ...patient, program: null })).toEqual([]);
  });
});

describe('buildWorkouts', () => {
  it('привязывает сессию к слоту и считает статус done', () => {
    const workouts = buildWorkouts([planned()], [session()], '2026-10-20');
    expect(workouts).toHaveLength(1);
    expect(workouts[0].status).toBe('done');
    expect(workouts[0].actual_reps).toBe(10);
    expect(workouts[0].correct_ratio).toBeCloseTo(0.8);
    expect(workouts[0].session_ids).toEqual(['s-1']);
  });

  it('без факта прошедший день — пропуск, будущий — future', () => {
    const [past] = buildWorkouts([planned()], [], '2026-10-25');
    expect(past.status).toBe('missed');
    const [future] = buildWorkouts(
      [planned({ date: '2026-11-01' })],
      [],
      '2026-10-25',
    );
    expect(future.status).toBe('future');
  });

  it('сегодняшнее занятие до наступления времени — future, после — missed', () => {
    const plan = planned({ date: '2026-10-25', time_of_day: '18:00:00' });
    expect(buildWorkouts([plan], [], '2026-10-25', '09:00:00')[0].status).toBe(
      'future',
    );
    expect(buildWorkouts([plan], [], '2026-10-25', '19:00:00')[0].status).toBe(
      'missed',
    );
  });

  it('частичное выполнение даёт partial', () => {
    const plan = planned({
      exercises: [
        { exercise_id: 'squat', sets: 1, reps_per_set: 10, order_in_session: 1 },
        {
          exercise_id: 'knee_flexion',
          sets: 1,
          reps_per_set: 8,
          order_in_session: 2,
        },
      ],
    });
    const [workout] = buildWorkouts([plan], [session()], '2026-10-20');
    expect(workout.status).toBe('partial');
    expect(workout.exercises[1].has_session).toBe(false);
  });

  it('сессия в пределах ±3 дней привязывается к плану', () => {
    const workouts = buildWorkouts(
      [planned()],
      [session({ id: 's-close', started_at: '2026-10-21T10:00:00' })],
      '2026-10-25',
    );
    expect(workouts).toHaveLength(1);
    expect(workouts[0].session_ids).toEqual(['s-close']);
  });

  it('далёкая сессия становится внеплановым занятием', () => {
    const workouts = buildWorkouts(
      [planned()],
      [session({ id: 's-extra', started_at: '2026-10-05T10:00:00' })],
      '2026-10-25',
    );
    const extra = workouts.find((w) => w.planned_id === 'actual-s-extra');
    expect(extra).toBeDefined();
    expect(extra?.status).toBe('done');
    expect(extra?.exercises[0].session_id).toBe('s-extra');
  });
});

describe('workoutTotals', () => {
  it('считает выполненные, минуты и повторы', () => {
    const workouts = buildWorkouts([planned()], [session()], '2026-10-20');
    const totals = workoutTotals(workouts);
    expect(totals.done).toBe(1);
    expect(totals.minutes).toBe(2);
    expect(totals.reps).toBe(10);
  });
});

describe('avgCycleMs', () => {
  it('делит длительность на число повторов', () => {
    expect(avgCycleMs(session())).toBe(12_000);
  });

  it('без повторов — null', () => {
    const empty = session();
    empty.summary.total_reps = 0;
    expect(avgCycleMs(empty)).toBeNull();
  });
});
