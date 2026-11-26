import { useMemo } from 'react';
import { formatDuration } from './duration';
import { SLOTS } from './programSettings';
import type { PilotSession } from './types';

interface Props {
  month: Date;
  sessions: PilotSession[];
  onMonthChange: (month: Date) => void;
}

function isoDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function slotLabel(session: PilotSession): string {
  return SLOTS.find(({ key }) => key === session.slot)?.title ?? 'Вечер';
}

function slotShort(slot: PilotSession['slot']): string {
  return SLOTS.find(({ key }) => key === slot)?.short ?? 'В';
}

function statusOf(session: PilotSession, today: string): 'done' | 'overdue' | 'pending' {
  if (session.status === 'COMPLETED') return 'done';
  return session.date < today ? 'overdue' : 'pending';
}

export function MonthCalendar({ month, sessions, onMonthChange }: Props) {
  const today = isoDay(new Date());
  const byDate = useMemo(() => {
    const map = new Map<string, PilotSession[]>();
    for (const session of sessions) {
      const list = map.get(session.date) ?? [];
      list.push(session);
      map.set(session.date, list);
    }
    return map;
  }, [sessions]);

  const cells = useMemo(() => {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const first = new Date(year, monthIndex, 1);
    const leading = (first.getDay() + 6) % 7;
    const days = new Date(year, monthIndex + 1, 0).getDate();
    const result: Array<{ date: string; day: number } | null> = [];
    for (let i = 0; i < leading; i += 1) result.push(null);
    for (let day = 1; day <= days; day += 1) {
      result.push({ date: isoDay(new Date(year, monthIndex, day)), day });
    }
    while (result.length % 7 !== 0) result.push(null);
    return result;
  }, [month]);

  const monthLabel = month.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });

  return (
    <div className="pilot-calendar">
      <div className="pilot-calendar-head">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          aria-label="Предыдущий месяц"
        >
          ←
        </button>
        <strong style={{ textTransform: 'capitalize' }}>{monthLabel}</strong>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          aria-label="Следующий месяц"
        >
          →
        </button>
      </div>

      <div className="pilot-calendar-grid" role="grid" aria-label="Календарь выполнения комплексов">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((weekday) => (
          <div key={weekday} className="pilot-calendar-weekday" role="columnheader">
            {weekday}
          </div>
        ))}
        {cells.map((cell, index) => {
          if (!cell) return <div key={`empty-${index}`} className="pilot-calendar-day pilot-calendar-day--empty" />;
          const daySessions = byDate.get(cell.date) ?? [];
          const isToday = cell.date === today;
          return (
            <div
              key={cell.date}
              className={`pilot-calendar-day${isToday ? ' pilot-calendar-day--today' : ''}`}
              role="gridcell"
              aria-label={cell.date}
            >
              <span className="pilot-calendar-number">{cell.day}</span>
              <div className="pilot-calendar-markers">
                {daySessions.map((session) => {
                  const status = statusOf(session, today);
                  const label = slotLabel(session);
                  const title = status === 'done'
                    ? `${label} комплекс выполнен за ${formatDuration(session.duration_seconds)}`
                    : status === 'overdue'
                      ? `${label} комплекс пропущен`
                      : `${label} комплекс запланирован`;
                  return (
                    <span
                      key={`${session.date}-${session.slot}`}
                      className={`pilot-marker pilot-marker--${status}`}
                      title={title}
                      aria-label={title}
                    >
                      {slotShort(session.slot)}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="pilot-legend">
        <span><i className="pilot-marker pilot-marker--done">У/Д/В</i> выполнен</span>
        <span><i className="pilot-marker pilot-marker--pending">У/Д/В</i> запланирован</span>
        <span><i className="pilot-marker pilot-marker--overdue">У/Д/В</i> просрочен</span>
      </div>
    </div>
  );
}
