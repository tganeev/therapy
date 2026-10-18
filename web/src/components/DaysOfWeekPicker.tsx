// Выбор дней недели (пн–вс). Значения — ISO 1..7.

const DAYS: { value: number; short: string; full: string }[] = [
  { value: 1, short: 'Пн', full: 'Понедельник' },
  { value: 2, short: 'Вт', full: 'Вторник' },
  { value: 3, short: 'Ср', full: 'Среда' },
  { value: 4, short: 'Чт', full: 'Четверг' },
  { value: 5, short: 'Пт', full: 'Пятница' },
  { value: 6, short: 'Сб', full: 'Суббота' },
  { value: 7, short: 'Вс', full: 'Воскресенье' },
];

export function DaysOfWeekPicker({
  value,
  onChange,
  disabled,
}: {
  value: number[];
  onChange: (days: number[]) => void;
  disabled?: boolean;
}) {
  function toggle(day: number) {
    if (disabled) return;
    const next = value.includes(day)
      ? value.filter((d) => d !== day)
      : [...value, day].sort((a, b) => a - b);
    onChange(next);
  }

  return (
    <div className="days-picker" role="group" aria-label="Дни недели">
      {DAYS.map((day) => {
        const active = value.includes(day.value);
        return (
          <button
            key={day.value}
            type="button"
            className={`day-btn${active ? ' day-btn--active' : ''}`}
            aria-pressed={active}
            aria-label={day.full}
            title={day.full}
            disabled={disabled}
            onClick={() => toggle(day.value)}
          >
            {day.short}
          </button>
        );
      })}
    </div>
  );
}

/** Человекочитаемая подпись дней: «пн, ср, пт». */
export function daysLabel(days: number[]): string {
  if (days.length === 0) return '—';
  return days
    .slice()
    .sort((a, b) => a - b)
    .map((d) => DAYS.find((x) => x.value === d)?.short.toLowerCase() ?? String(d))
    .join(', ');
}