import { describe, expect, it } from 'vitest';
import {
  addPlannedExercise,
  addPlannedSession,
  formatPeriod,
  hasTimeConflict,
  isWithinPeriod,
  isoWeekday,
  monthGrid,
  nextFreeTime,
  periodEnd,
  plannedByDate,
  planToTemplates,
  removePlannedExercise,
  removePlannedSession,
  renumberPlan,
  shiftMonth,
  updatePlannedSession,
  validatePlan,
  weekdayName,
} from './calendar';
import type { PlannedSession } from '../api/types';

function session(overrides: Partial<PlannedSession> = {}): PlannedSession {
  return {
    id: 'ps-1',
    date: '2026-10-19',
    order_in_day: 1,
    time_of_day: '08:00:00',
    seq_no: 1,
    note: null,
    title: 'Тренировка',
    exercises: [
      { exercise_id: 'squat', sets: 3, reps_per_set: 10, order_in_session: 1 },
    ],
    ...overrides,
  };
}

describe('monthGrid', () => {
  it('всегда 42 дня, начиная с понедельника', () => {
    const cells = monthGrid(2026, 10);
    expect(cells).toHaveLength(42);
    expect(cells[0].weekday).toBe(1);
    // 1 октября 2026 — четверг
    const first = cells.find((c) => c.date === '2026-10-01');
    expect(first?.weekday).toBe(4);
    expect(first?.inMonth).toBe(true);
  });

  it('дни соседних месяцев помечены inMonth=false', () => {
    const cells = monthGrid(2026, 10);
    expect(cells[0].date < '2026-10-01').toBe(true);
    expect(cells[0].inMonth).toBe(false);
  });
});

describe('shiftMonth', () => {
  it('переходит через границы года', () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
  });
});

describe('isoWeekday / weekdayName', () => {
  it('пн=1, вс=7', () => {
    expect(isoWeekday('2026-10-19')).toBe(1);
    expect(isoWeekday('2026-10-25')).toBe(7);
    expect(weekdayName('2026-10-19')).toBe('Понедельник');
  });
});

describe('addPlannedSession / removePlannedSession', () => {
  it('добавляет занятие и нумерует сквозным seq_no', () => {
    const one = addPlannedSession([], 'p1', '2026-10-19', 'Утро');
    expect(one).toHaveLength(1);
    expect(one[0].seq_no).toBe(1);
    expect(one[0].date).toBe('2026-10-19');
    expect(one[0].exercises).toHaveLength(1);

    const two = addPlannedSession(one, 'p1', '2026-10-21', 'Вечер');
    expect(two).toHaveLength(2);
    expect(two[1].seq_no).toBe(2);
  });

  it('принимает свободное время и не меняет существующие занятия', () => {
    const first = addPlannedSession([], 'p1', '2026-10-19', 'Утро', '08:00:00');
    const plan = addPlannedSession(first, 'p1', '2026-10-19', 'Вечер', '09:00:00');
    expect(plan.map((s) => s.time_of_day)).toEqual(['08:00:00', '09:00:00']);
    expect(plan.map((s) => s.title)).toEqual(['Утро', 'Вечер']);
  });

  it('order_in_day растёт внутри дня и перенумеровывается', () => {
    let plan = addPlannedSession([], 'p1', '2026-10-19', 'Утро');
    plan = addPlannedSession(plan, 'p1', '2026-10-19', 'Вечер');
    expect(plan.map((s) => s.order_in_day)).toEqual([1, 2]);

    plan = removePlannedSession(plan, plan[0].id);
    expect(plan).toHaveLength(1);
    expect(plan[0].order_in_day).toBe(1);
  });

  it('удаление всех занятий даёт пустой план', () => {
    const plan = addPlannedSession([], 'p1', '2026-10-19');
    expect(removePlannedSession(plan, plan[0].id)).toEqual([]);
  });
});

describe('renumberPlan', () => {
  it('сортирует по дате и времени, seq_no сквозной', () => {
    const plan = renumberPlan([
      session({ id: 'b', date: '2026-10-21', time_of_day: '08:00:00' }),
      session({ id: 'a', date: '2026-10-19', time_of_day: '19:00:00' }),
      session({ id: 'c', date: '2026-10-19', time_of_day: '08:00:00' }),
    ]);
    expect(plan.map((s) => s.id)).toEqual(['c', 'a', 'b']);
    expect(plan.map((s) => s.seq_no)).toEqual([1, 2, 3]);
    expect(plan.map((s) => s.order_in_day)).toEqual([1, 2, 1]);
  });
});

describe('updatePlannedSession', () => {
  it('меняет дату и переносит занятие', () => {
    const plan = updatePlannedSession([session()], 'ps-1', {
      date: '2026-10-22',
    });
    expect(plan[0].date).toBe('2026-10-22');
  });
});

describe('plannedByDate', () => {
  it('группирует по датам и сортирует по времени', () => {
    const map = plannedByDate([
      session({ id: 'a', time_of_day: '19:00:00' }),
      session({ id: 'b', time_of_day: '07:00:00' }),
    ]);
    expect(map.get('2026-10-19')?.map((s) => s.id)).toEqual(['b', 'a']);
  });
});

describe('упражнения в занятии', () => {
  it('добавляет и удаляет с перенумерацией order_in_session', () => {
    let plan = addPlannedExercise([session()], 'ps-1');
    expect(plan[0].exercises).toHaveLength(2);
    expect(plan[0].exercises[1].order_in_session).toBe(2);

    plan = removePlannedExercise(plan, 'ps-1', 0);
    expect(plan[0].exercises).toHaveLength(1);
    expect(plan[0].exercises[0].order_in_session).toBe(1);
  });
});

describe('planToTemplates', () => {
  it('собирает шаблоны по времени и названию', () => {
    const templates = planToTemplates([
      session({ id: 'a', date: '2026-10-19' }),
      session({ id: 'b', date: '2026-10-21' }),
    ]);
    expect(templates).toHaveLength(1);
    expect(templates[0].days_of_week).toEqual([1, 3]);
  });
});

describe('isWithinPeriod / periodEnd', () => {
  it('границы периода включительно', () => {
    expect(isWithinPeriod('2026-10-19', '2026-10-19', 1)).toBe(true);
    expect(isWithinPeriod('2026-10-25', '2026-10-19', 1)).toBe(true);
    expect(isWithinPeriod('2026-10-26', '2026-10-19', 1)).toBe(false);
    expect(isWithinPeriod('2026-10-18', '2026-10-19', 1)).toBe(false);
  });

  it('период 4 недели: последний день — 28-й', () => {
    expect(periodEnd('2026-10-19', 4)).toBe('2026-11-15');
    expect(isWithinPeriod('2026-11-15', '2026-10-19', 4)).toBe(true);
    expect(isWithinPeriod('2026-11-16', '2026-10-19', 4)).toBe(false);
  });

  it('некорректный период → false', () => {
    expect(isWithinPeriod('2026-10-19', '', 4)).toBe(false);
    expect(isWithinPeriod('2026-10-19', '2026-10-19', 0)).toBe(false);
  });
});

describe('hasTimeConflict / nextFreeTime', () => {
  it('находит конфликт по дате и времени', () => {
    const plan = [session({ id: 'a', date: '2026-10-19', time_of_day: '08:00:00' })];
    const conflict = hasTimeConflict(plan, '2026-10-19', '08:00:00');
    expect(conflict?.id).toBe('a');
  });

  it('исключает само занятие при переносе', () => {
    const plan = [session({ id: 'a', date: '2026-10-19', time_of_day: '08:00:00' })];
    expect(hasTimeConflict(plan, '2026-10-19', '08:00:00', 'a')).toBeNull();
  });

  it('другое время — без конфликта', () => {
    const plan = [session({ id: 'a', time_of_day: '08:00:00' })];
    expect(hasTimeConflict(plan, '2026-10-19', '10:00:00')).toBeNull();
  });

  it('nextFreeTime обходит занятые часы', () => {
    const plan = [
      session({ id: 'a', date: '2026-10-19', time_of_day: '07:00:00' }),
      session({ id: 'b', date: '2026-10-19', time_of_day: '08:00:00' }),
    ];
    expect(nextFreeTime(plan, '2026-10-19')).toBe('09:00:00');
  });

  it('nextFreeTime на пустой день — 07:00', () => {
    expect(nextFreeTime([], '2026-10-19')).toBe('07:00:00');
  });
});

describe('validatePlan', () => {
  const options = { startsOn: '2026-10-19', periodWeeks: 4, today: '2026-10-20' };

  it('пустой план — ошибка', () => {
    const result = validatePlan([], options);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('хотя бы одно занятие');
  });

  it('корректный план — без ошибок и предупреждений', () => {
    const plan = [
      session({ id: 'a', date: '2026-10-21', time_of_day: '08:00:00' }),
      session({ id: 'b', date: '2026-10-22', time_of_day: '08:00:00' }),
    ];
    const result = validatePlan(plan, options);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('пересечение по времени — ошибка', () => {
    const plan = [
      session({ id: 'a', date: '2026-10-21', time_of_day: '08:00:00', title: 'Утро' }),
      session({ id: 'b', date: '2026-10-21', time_of_day: '08:00:00', title: 'Дубль' }),
    ];
    const result = validatePlan(plan, options);
    expect(result.errors.length).toBe(1);
    expect(result.errors[0]).toContain('пересечение');
  });

  it('занятие без упражнений — ошибка', () => {
    const plan = [session({ id: 'a', date: '2026-10-21', exercises: [] })];
    const result = validatePlan(plan, options);
    expect(result.errors.some((e) => e.includes('нет ни одного упражнения'))).toBe(
      true,
    );
  });

  it('дата вне периода — предупреждение, не ошибка', () => {
    const plan = [session({ id: 'a', date: '2026-12-01', time_of_day: '08:00:00' })];
    const result = validatePlan(plan, options);
    expect(result.errors).toEqual([]);
    expect(result.warnings.some((w) => w.includes('вне периода'))).toBe(true);
  });

  it('прошедшая дата — предупреждение', () => {
    const plan = [session({ id: 'a', date: '2026-10-19', time_of_day: '08:00:00' })];
    const result = validatePlan(plan, options);
    expect(result.warnings.some((w) => w.includes('прошедших'))).toBe(true);
  });
});

describe('formatPeriod', () => {
  it('выводит начало и конец периода', () => {
    expect(formatPeriod('2026-10-19', 4)).toContain('—');
    expect(formatPeriod('2026-10-19', 4)).toMatch(/\d{2}\.\d{2}\.\d{4}/);
  });
});
