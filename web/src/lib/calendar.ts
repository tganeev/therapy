// Календарь назначений (форма 7) и операции над планом дат:
// сетка месяца, добавление/удаление занятий, сквозная нумерация.
// Чистые функции без React — покрываются тестами.

import type {
  PlannedSession,
  SessionTemplate,
  TemplateExercise,
} from '../api/types';
import { isoDay } from './format';

/** Один день сетки календаря. */
export interface CalendarCell {
  /** ISO-дата (YYYY-MM-DD). */
  date: string;
  /** Номер дня месяца. */
  day: number;
  /** День относится к отображаемому месяцу. */
  inMonth: boolean;
  /** День недели: 1..7, пн=1. */
  weekday: number;
}

/** Названия дней недели (пн=1). */
export const WEEKDAY_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const WEEKDAY_FULL = [
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
  'Воскресенье',
];

/** ISO-день недели (пн=1 .. вс=7). */
export function isoWeekday(date: string): number {
  const d = new Date(`${date}T00:00:00`);
  return ((d.getDay() + 6) % 7) + 1;
}

/** Полное название дня недели для даты. */
export function weekdayName(date: string): string {
  return WEEKDAY_FULL[isoWeekday(date) - 1];
}

/** Название месяца и года: «Октябрь 2026». */
export function monthTitle(year: number, month: number): string {
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
}

/** Пн–вс сетка месяца: 6 недель, чтобы высота не «прыгала». */
export function monthGrid(year: number, month: number): CalendarCell[] {
  const first = new Date(year, month - 1, 1);
  const firstWeekday = ((first.getDay() + 6) % 7) + 1;
  const start = new Date(year, month - 1, 1 - (firstWeekday - 1));
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    cells.push({
      date: isoDay(d),
      day: d.getDate(),
      inMonth: d.getMonth() === month - 1,
      weekday: ((d.getDay() + 6) % 7) + 1,
    });
  }
  return cells;
}

/** Сдвиг месяца на delta (±1). */
export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

/** Дата → список занятий (отсортированы по времени). */
export function plannedByDate(
  planned: PlannedSession[],
): Map<string, PlannedSession[]> {
  const map = new Map<string, PlannedSession[]>();
  for (const session of planned) {
    const list = map.get(session.date) ?? [];
    list.push(session);
    map.set(session.date, list);
  }
  for (const list of map.values()) {
    list.sort(
      (a, b) =>
        a.time_of_day.localeCompare(b.time_of_day) ||
        a.order_in_day - b.order_in_day,
    );
  }
  return map;
}

/** Пустое занятие на дату (по умолчанию — присед 3×10). */
export function makePlannedSession(
  patientId: string,
  date: string,
  orderInDay: number,
  seqNo: number,
  title?: string,
  timeOfDay = '08:00:00',
): PlannedSession {
  return {
    id: `ps-${patientId}-${date}-${orderInDay}`,
    date,
    order_in_day: orderInDay,
    time_of_day: timeOfDay,
    seq_no: seqNo,
    note: null,
    title: title ?? `Сессия ${seqNo}`,
    exercises: [
      { exercise_id: 'squat', sets: 3, reps_per_set: 10, order_in_session: 1 },
    ],
  };
}

/**
 * Перенумерация плана: `order_in_day` — по времени внутри дня,
 * `seq_no` — сквозной по возрастанию даты.
 */
export function renumberPlan(planned: PlannedSession[]): PlannedSession[] {
  const sorted = [...planned].sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.time_of_day.localeCompare(b.time_of_day),
  );
  let seq = 1;
  let currentDate = '';
  let orderInDay = 0;
  const result: PlannedSession[] = [];
  for (const session of sorted) {
    if (session.date !== currentDate) {
      currentDate = session.date;
      orderInDay = 0;
    }
    orderInDay += 1;
    result.push({ ...session, order_in_day: orderInDay, seq_no: seq });
    seq += 1;
  }
  return result;
}

/**
 * Добавляет занятие на дату; возвращает нормализованный план.
 * Время можно передать явно — тогда его не нужно «доправлять» снаружи
 * (раньше страница назначала свободное время всем занятиям дня с 08:00,
 * включая уже существующее).
 */
export function addPlannedSession(
  planned: PlannedSession[],
  patientId: string,
  date: string,
  title?: string,
  timeOfDay = '08:00:00',
): PlannedSession[] {
  const inDay = planned.filter((s) => s.date === date).length;
  const created = makePlannedSession(
    patientId,
    date,
    inDay + 1,
    planned.length + 1,
    title,
    timeOfDay,
  );
  return renumberPlan([...planned, created]);
}

/** Удаляет занятие по id. */
export function removePlannedSession(
  planned: PlannedSession[],
  id: string,
): PlannedSession[] {
  return renumberPlan(planned.filter((s) => s.id !== id));
}

/** Обновляет занятие по id. */
export function updatePlannedSession(
  planned: PlannedSession[],
  id: string,
  patch: Partial<PlannedSession>,
): PlannedSession[] {
  return renumberPlan(
    planned.map((session) =>
      session.id === id ? { ...session, ...patch } : session,
    ),
  );
}

/** Обновляет упражнение внутри занятия. */
export function updatePlannedExercise(
  planned: PlannedSession[],
  id: string,
  exerciseIndex: number,
  patch: Partial<TemplateExercise>,
): PlannedSession[] {
  return planned.map((session) =>
    session.id === id
      ? {
          ...session,
          exercises: session.exercises.map((item, i) =>
            i === exerciseIndex ? { ...item, ...patch } : item,
          ),
        }
      : session,
  );
}

/** Добавляет упражнение в занятие. */
export function addPlannedExercise(
  planned: PlannedSession[],
  id: string,
): PlannedSession[] {
  return planned.map((session) =>
    session.id === id
      ? {
          ...session,
          exercises: [
            ...session.exercises,
            {
              exercise_id: 'squat',
              sets: 2,
              reps_per_set: 10,
              order_in_session: session.exercises.length + 1,
            },
          ],
        }
      : session,
  );
}

/** Удаляет упражнение из занятия по индексу. */
export function removePlannedExercise(
  planned: PlannedSession[],
  id: string,
  exerciseIndex: number,
): PlannedSession[] {
  return planned.map((session) =>
    session.id === id
      ? {
          ...session,
          exercises: session.exercises
            .filter((_, i) => i !== exerciseIndex)
            .map((item, i) => ({ ...item, order_in_session: i + 1 })),
        }
      : session,
  );
}

/** Шаблоны для бэкенда, собранные из явного плана дат. */
export function planToTemplates(planned: PlannedSession[]): SessionTemplate[] {
  const templates = new Map<string, SessionTemplate>();
  for (const session of planned) {
    const key = `${session.time_of_day}|${session.title ?? ''}`;
    const existing = templates.get(key);
    const weekday = isoWeekday(session.date);
    if (existing) {
      if (!existing.days_of_week.includes(weekday)) {
        existing.days_of_week.push(weekday);
      }
      continue;
    }
    templates.set(key, {
      seq_no: templates.size + 1,
      title: session.title ?? `Сессия ${templates.size + 1}`,
      time_of_day: session.time_of_day,
      days_of_week: [weekday],
      exercises: session.exercises.map((item) => ({ ...item })),
    });
  }
  for (const template of templates.values()) {
    template.days_of_week.sort((a, b) => a - b);
  }
  return [...templates.values()];
}
// ---------------------------------------------------------------- валидация

/** Попадает ли дата в период программы (включительно). */
export function isWithinPeriod(
  date: string,
  startsOn: string,
  periodWeeks: number,
): boolean {
  if (!startsOn || periodWeeks <= 0) return false;
  if (date < startsOn) return false;
  const start = new Date(`${startsOn}T00:00:00`);
  const end = new Date(start);
  end.setDate(start.getDate() + periodWeeks * 7 - 1);
  return date <= isoDay(end);
}

/** Последний день периода программы (ISO). */
export function periodEnd(startsOn: string, periodWeeks: number): string {
  const start = new Date(`${startsOn}T00:00:00`);
  const end = new Date(start);
  end.setDate(start.getDate() + Math.max(1, periodWeeks) * 7 - 1);
  return isoDay(end);
}

/**
 * Занятие на ту же дату и время (кроме `excludeId`).
 * Возвращает конфликтующее занятие или null.
 */
export function hasTimeConflict(
  planned: PlannedSession[],
  date: string,
  timeOfDay: string,
  excludeId?: string,
): PlannedSession | null {
  return (
    planned.find(
      (session) =>
        session.id !== excludeId &&
        session.date === date &&
        session.time_of_day === timeOfDay,
    ) ?? null
  );
}

/**
 * Следующее свободное время в этот день: 08:00 → 09:00 → 10:00 …
 * Если всё занято до 22:00 — возвращает «23:00» как крайний вариант.
 */
export function nextFreeTime(
  planned: PlannedSession[],
  date: string,
  excludeId?: string,
): string {
  const taken = new Set(
    planned
      .filter((session) => session.date === date && session.id !== excludeId)
      .map((session) => session.time_of_day),
  );
  for (let hour = 7; hour <= 22; hour += 1) {
    const candidate = `${String(hour).padStart(2, '0')}:00:00`;
    if (!taken.has(candidate)) return candidate;
  }
  return '23:00:00';
}

export interface PlanValidation {
  /** Блокируют сохранение. */
  errors: string[];
  /** Показываются, но не мешают сохранить. */
  warnings: string[];
}

/**
 * Проверка плана назначений.
 *
 * Ошибки: два занятия в один день в одно время, пустое занятие.
 * Предупреждения: дата вне периода программы, прошедшая дата,
 * занятие без упражнений.
 */
export function validatePlan(
  planned: PlannedSession[],
  options: { startsOn: string; periodWeeks: number; today?: string },
): PlanValidation {
  const { startsOn, periodWeeks, today = isoDay(new Date()) } = options;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (planned.length === 0) {
    errors.push('Добавьте хотя бы одно занятие в календаре');
    return { errors, warnings };
  }

  const slots = new Map<string, string>();
  let outsidePeriod = 0;
  let inPast = 0;
  let empty = 0;

  for (const [index, session] of planned.entries()) {
    const label = `Занятие ${index + 1} (${session.date})`;

    if (session.exercises.length === 0) {
      empty += 1;
      errors.push(`${label}: нет ни одного упражнения`);
    }

    const key = `${session.date}|${session.time_of_day}`;
    const existing = slots.get(key);
    if (existing) {
      errors.push(
        `${label}: пересечение по времени ${session.time_of_day.slice(0, 5)} с занятием «${existing}»`,
      );
    } else {
      slots.set(key, session.title ?? `№${session.seq_no}`);
    }

    if (!isWithinPeriod(session.date, startsOn, periodWeeks)) {
      outsidePeriod += 1;
    }
    if (session.date < today) {
      inPast += 1;
    }
  }

  if (outsidePeriod > 0) {
    warnings.push(
      `${outsidePeriod} ${outsidePeriod === 1 ? 'занятие' : 'занятий'} вне периода программы (${formatPeriod(startsOn, periodWeeks)})`,
    );
  }
  if (inPast > 0) {
    warnings.push(
      `${inPast} ${inPast === 1 ? 'занятие' : 'занятий'} в прошедших датах — пациент их уже не увидит`,
    );
  }
  if (empty > 0) {
    warnings.push(`${empty} занятий без упражнений`);
  }

  return { errors, warnings };
}

/** Подпись периода: «19.10.2026 — 15.11.2026». */
export function formatPeriod(startsOn: string, periodWeeks: number): string {
  const end = periodEnd(startsOn, periodWeeks);
  const fmt = (iso: string) =>
    new Date(`${iso}T00:00:00`).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  return `${fmt(startsOn)} — ${fmt(end)}`;
}
