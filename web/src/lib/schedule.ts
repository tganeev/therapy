// Генерация плана занятий из шаблонов — клиентское зеркало
// `server/app/services/planning.py::generate_plan`. Нужно демо-режиму,
// чтобы новый пациент получал план без бэкенда.

import type {
  PlannedSession,
  ProgramAssignInput,
  ProgramAssignment,
  ProgramDetail,
  SessionTemplate,
} from '../api/types';

/** ISO-день для даты. */
function isoDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDay(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

/** Дни недели (1..7, пн=1) в периоде от `startsOn`. */
export function weekDates(startsOn: string, periodWeeks: number, days: number[]): string[] {
  const start = parseDay(startsOn);
  const result = new Set<string>();
  for (let week = 0; week < periodWeeks; week += 1) {
    for (let offset = 0; offset < 7; offset += 1) {
      const d = new Date(start);
      d.setDate(start.getDate() + week * 7 + offset);
      const iso = (d.getDay() + 6) % 7 + 1; // JS: вс=0 → ISO: вс=7
      if (days.includes(iso)) result.add(isoDay(d));
    }
  }
  return [...result].sort();
}

/** id для планового занятия в демо-режиме (детерминированный по дате). */
function plannedId(patientId: string, date: string, order: number): string {
  return `ps-${patientId}-${date}-${order}`;
}

/**
 * Собирает план из шаблонов: для каждой даты — занятия по времени,
 * `order_in_day` 1..N, сквозной `seq_no`.
 */
export function buildSchedule(
  patientId: string,
  input: ProgramAssignInput,
  startSeq: number,
): PlannedSession[] {
  const perDay = new Map<string, SessionTemplate[]>();
  for (const template of input.templates) {
    for (const date of weekDates(input.starts_on, input.period_weeks, template.days_of_week)) {
      const list = perDay.get(date) ?? [];
      list.push(template);
      perDay.set(date, list);
    }
  }

  const planned: PlannedSession[] = [];
  let seq = startSeq;
  for (const date of [...perDay.keys()].sort()) {
    const list = [...perDay.get(date)!].sort((a, b) =>
      a.time_of_day.localeCompare(b.time_of_day) || a.seq_no - b.seq_no,
    );
    list.forEach((template, index) => {
      planned.push({
        id: plannedId(patientId, date, index + 1),
        date,
        order_in_day: index + 1,
        time_of_day: template.time_of_day,
        seq_no: seq,
        note: null,
        // Название шаблона должно попасть в план: иначе в карточках
        // занятий пациент видит безликое «Сессия N».
        title: template.title,
        exercises: template.exercises.map((e) => ({ ...e })),
      });
      seq += 1;
    });
  }
  return planned;
}

/** Собирает `ProgramDetail` для демо-режима. */
export function makeProgramDetail(
  patientId: string,
  input: ProgramAssignInput,
  history: ProgramAssignment[],
): ProgramDetail {
  const assignment: ProgramAssignment = {
    id: `assign-${patientId}-${Date.now()}`,
    title: input.title,
    period_weeks: input.period_weeks,
    starts_on: input.starts_on,
    ended_at: null,
    created_at: isoDay(new Date()),
  };
  const previous = history.map((row) => ({ ...row, ended_at: row.ended_at ?? isoDay(new Date()) }));
  const planned = input.planned_sessions
    ? input.planned_sessions
    : buildSchedule(patientId, input, 1);
  return {
    assignment,
    templates: input.templates,
    planned_sessions: planned,
    history: [assignment, ...previous],
  };
}