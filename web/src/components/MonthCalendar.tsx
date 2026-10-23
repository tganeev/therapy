// Календарь месяца (форма 7 «Назначение программы» и форма 11 «Мои тренировки»).
// Универсальный: принимает разметку дат снаружи, поэтому используется и
// врачом (кружок = назначено), и пациентом (● назначено, ✓ выполнено).

import type { ReactNode } from 'react';
import { monthGrid, monthTitle, shiftMonth, WEEKDAY_SHORT } from '../lib/calendar';

export interface CalendarMark {
  /** Что нарисовать в правом нижнем углу дня. */
  symbol: string;
  /** Подсказка при наведении. */
  title?: string;
  tone?: 'accent' | 'good' | 'warn' | 'bad';
}

export function MonthCalendar({
  year,
  month,
  onChangeMonth,
  marks,
  onPickDay,
  hint,
  footer,
  compact,
}: {
  year: number;
  month: number;
  onChangeMonth: (next: { year: number; month: number }) => void;
  /** Разметка дат: ISO-дата → метки. */
  marks?: Map<string, CalendarMark[]>;
  /** Клик по дню (добавить/убрать занятие). */
  onPickDay?: (date: string) => void;
  /** Подсказка под календарём. */
  hint?: ReactNode;
  /** Дополнительный футер (легенда). */
  footer?: ReactNode;
  compact?: boolean;
}) {
  const cells = monthGrid(year, month);

  return (
    <div className={`calendar${compact ? ' calendar--compact' : ''}`}>
      <div className="calendar-head">
        <span className="calendar-title">{monthTitle(year, month)}</span>
        <span className="calendar-nav">
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => onChangeMonth(shiftMonth(year, month, -1))}
            aria-label="Предыдущий месяц"
          >
            ◀
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => onChangeMonth(shiftMonth(year, month, 1))}
            aria-label="Следующий месяц"
          >
            ▶
          </button>
        </span>
      </div>

      <div className="calendar-weekdays" aria-hidden="true">
        {WEEKDAY_SHORT.map((name) => (
          <span key={name} className="calendar-weekday">
            {name}
          </span>
        ))}
      </div>

      <div className="calendar-grid" role="grid">
        {cells.map((cell) => {
          const cellMarks = marks?.get(cell.date) ?? [];
          const classes = [
            'calendar-day',
            cell.inMonth ? '' : 'calendar-day--muted',
            cellMarks.length > 0 ? 'calendar-day--marked' : '',
            onPickDay ? 'calendar-day--clickable' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={cell.date}
              className={classes}
              role="gridcell"
              aria-label={cell.date}
              title={cellMarks.map((mark) => mark.title).filter(Boolean).join(', ')}
              onClick={onPickDay ? () => onPickDay(cell.date) : undefined}
            >
              <span className="calendar-day-number">{cell.day}</span>
              {cellMarks.length > 0 && (
                <span className="calendar-marks">
                  {cellMarks.map((mark, index) => (
                    <span
                      key={`${cell.date}-${index}`}
                      className={`calendar-mark calendar-mark--${mark.tone ?? 'accent'}`}
                      aria-hidden="true"
                    >
                      {mark.symbol}
                    </span>
                  ))}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {hint && <p className="calendar-hint">{hint}</p>}
      {footer && <div className="calendar-legend">{footer}</div>}
    </div>
  );
}