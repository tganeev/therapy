import { describe, expect, it } from 'vitest';
import { buildSchedule, makeProgramDetail, weekDates } from './schedule';
import type { ProgramAssignInput, SessionTemplate } from '../api/types';

function template(overrides: Partial<SessionTemplate> = {}): SessionTemplate {
  return {
    seq_no: 1,
    title: 'Сессия 1',
    time_of_day: '08:00:00',
    days_of_week: [1, 3, 5],
    exercises: [{ exercise_id: 'squat', sets: 3, reps_per_set: 10, order_in_session: 1 }],
    ...overrides,
  };
}

function input(overrides: Partial<ProgramAssignInput> = {}): ProgramAssignInput {
  return {
    title: 'Реабилитация',
    period_weeks: 2,
    starts_on: '2026-10-19', // понедельник
    templates: [template()],
    ...overrides,
  };
}

describe('weekDates', () => {
  it('пн/ср/пт на 2 недели даёт 6 дат', () => {
    const dates = weekDates('2026-10-19', 2, [1, 3, 5]);
    expect(dates).toHaveLength(6);
    expect(dates[0]).toBe('2026-10-19');
    expect(dates[5]).toBe('2026-10-30');
  });

  it('один день недели на 1 неделю даёт 1 дату', () => {
    expect(weekDates('2026-10-19', 1, [4])).toEqual(['2026-10-22']);
  });

  it('пустой набор дней — пусто', () => {
    expect(weekDates('2026-10-19', 2, [])).toEqual([]);
  });
});

describe('buildSchedule', () => {
  it('разворачивает шаблон и нумерует сквозным seq_no', () => {
    const planned = buildSchedule('p-test', input(), 1);
    expect(planned).toHaveLength(6);
    expect(planned.map((p) => p.seq_no)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(planned[0].date).toBe('2026-10-19');
    expect(planned[0].title).toBe('Сессия 1');
    expect(planned[0].exercises[0].exercise_id).toBe('squat');
    expect(planned[0].exercises[0].sets).toBe(3);
  });

  it('не сбрасывает start seq при переназначении', () => {
    const planned = buildSchedule('p-test', input(), 11);
    expect(planned[0].seq_no).toBe(11);
  });

  it('два шаблона на один день получают order_in_day 1 и 2', () => {
    const planned = buildSchedule(
      'p-test',
      input({
        period_weeks: 1,
        templates: [
          template({ seq_no: 1, days_of_week: [1], time_of_day: '08:00:00' }),
          template({
            seq_no: 2,
            days_of_week: [1],
            time_of_day: '19:00:00',
            title: 'Вечерняя',
          }),
        ],
      }),
      1,
    );
    expect(planned).toHaveLength(2);
    expect(planned[0].order_in_day).toBe(1);
    expect(planned[0].time_of_day).toBe('08:00:00');
    expect(planned[1].order_in_day).toBe(2);
    expect(planned[1].time_of_day).toBe('19:00:00');
  });

  it('порядок внутри дня — по времени, а не по порядку шаблонов', () => {
    const planned = buildSchedule(
      'p-test',
      input({
        period_weeks: 1,
        templates: [
          template({ seq_no: 1, days_of_week: [1], time_of_day: '19:00:00' }),
          template({ seq_no: 2, days_of_week: [1], time_of_day: '07:00:00' }),
        ],
      }),
      1,
    );
    expect(planned[0].time_of_day).toBe('07:00:00');
    expect(planned[1].time_of_day).toBe('19:00:00');
  });
});

describe('makeProgramDetail', () => {
  it('создаёт назначение и историю', () => {
    const detail = makeProgramDetail('p-test', input({ period_weeks: 1 }), []);
    expect(detail.assignment.title).toBe('Реабилитация');
    expect(detail.assignment.ended_at).toBeNull();
    expect(detail.templates).toHaveLength(1);
    expect(detail.planned_sessions).toHaveLength(3); // пн/ср/пт × 1 неделя
    expect(detail.history).toHaveLength(1);
  });

  it('при переназначении закрывает предыдущую версию', () => {
    const first = makeProgramDetail('p-test', input({ period_weeks: 1 }), []);
    const second = makeProgramDetail('p-test', input({ title: 'Новая', period_weeks: 1 }), first.history);
    expect(second.assignment.title).toBe('Новая');
    expect(second.history.length).toBeGreaterThan(1);
    const old = second.history.find((row) => row.title !== 'Новая');
    expect(old?.ended_at).not.toBeNull();
  });

  it('использует переданный вручную план, если он есть', () => {
    const manual = [
      {
        id: 'ps-1',
        date: '2026-10-21',
        order_in_day: 1,
        time_of_day: '10:00:00',
        seq_no: 1,
        note: 'перенесено',
        exercises: [
          { exercise_id: 'squat' as const, sets: 2, reps_per_set: 5, order_in_session: 1 },
        ],
      },
    ];
    const detail = makeProgramDetail('p-test', input({ planned_sessions: manual }), []);
    expect(detail.planned_sessions).toEqual(manual);
  });
});