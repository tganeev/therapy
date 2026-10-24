// Форма «Календарь» (пункт меню врача 📅): занятия всех пациентов по дням.
// Раньше пункт меню вёл в 404.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DayStatus } from '../api/types';
import { MonthCalendar, type CalendarMark } from '../components/MonthCalendar';
import { EmptyState, ErrorBox, Loading } from '../components/ui';
import { useSchedule } from '../lib/useSchedule';
import { formatDate, isoDay } from '../lib/format';
import { buildScheduleOverview } from '../lib/workouts';

const STATUS_LABEL: Record<DayStatus, string> = {
  done: 'выполнено',
  partial: 'частично',
  missed: 'пропуск',
  future: 'впереди',
};

const STATUS_CHIP: Record<DayStatus, string> = {
  done: 'good',
  partial: 'warn',
  missed: 'bad',
  future: 'none',
};

/** Символ метки и цвет по статусу занятия. */
function markFor(status: DayStatus): CalendarMark {
  switch (status) {
    case 'done':
      return { symbol: '✓', tone: 'good', title: 'выполнено' };
    case 'partial':
      return { symbol: '◐', tone: 'warn', title: 'частично' };
    case 'missed':
      return { symbol: '!', tone: 'bad', title: 'пропуск' };
    default:
      return { symbol: '●', tone: 'accent', title: 'впереди' };
  }
}

export function DoctorCalendarPage() {
  const { data, loading, error } = useSchedule();
  const now = new Date();
  const [month, setMonth] = useState({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const today = isoDay(now);
  const [selected, setSelected] = useState(today);

  // Все занятия — для меток календаря.
  const allRows = useMemo(
    () => (data ? buildScheduleOverview(data) : []),
    [data],
  );

  const marks = useMemo(() => {
    const map = new Map<string, CalendarMark[]>();
    for (const row of allRows) {
      const list = map.get(row.date) ?? [];
      const mark = markFor(row.status);
      list.push({
        ...mark,
        title: `${row.time_of_day.slice(0, 5)} ${row.patient_name} — ${mark.title}`,
      });
      map.set(row.date, list);
    }
    return map;
  }, [allRows]);

  // Занятия выбранного дня.
  const dayRows = useMemo(
    () => allRows.filter((row) => row.date === selected),
    [allRows, selected],
  );

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;

  return (
    <section>
      <div className="page-head">
        <h1>Календарь занятий</h1>
        <p className="page-sub">
          Все пациенты на одной сетке. Клик по дню — занятия этого дня.
        </p>
      </div>

      <div className="card">
        <MonthCalendar
          year={month.year}
          month={month.month}
          onChangeMonth={setMonth}
          marks={marks}
          onPickDay={setSelected}
          footer={
            <>
              <span>✓ — выполнено</span>
              <span>◐ — частично</span>
              <span>! — пропуск</span>
              <span>● — впереди</span>
            </>
          }
        />
      </div>

      <div className="card">
        <div className="template-head">
          <h2>
            {formatDate(selected)}
            {selected === today ? ' · сегодня' : ''}
          </h2>
          <span className="cell-secondary">
            занятий: {dayRows.length}
          </span>
        </div>

        {dayRows.length === 0 ? (
          <EmptyState
            title="В этот день занятий нет"
            hint="Выберите день с меткой в календаре."
          />
        ) : (
          <ul className="days-list">
            {dayRows.map((row) => (
              <li
                key={`${row.patient_id}-${row.planned_id}`}
                className="day-row"
              >
                <span className="cell-primary">
                  {row.time_of_day.slice(0, 5)} · {row.patient_name}
                  <span className="cell-secondary" style={{ marginLeft: 8 }}>
                    {row.title}
                  </span>
                </span>
                <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <span className={`chip chip-${STATUS_CHIP[row.status]}`}>
                    {STATUS_LABEL[row.status]}
                  </span>
                  <Link
                    className="btn btn-ghost btn-small"
                    to={`/patients/${row.patient_id}/workouts/${row.planned_id}`}
                  >
                    Детали →
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
