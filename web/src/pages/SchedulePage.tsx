// Форма «Расписание» (пункт меню врача 📋): обзор занятий всех пациентов.
// Раньше пункт меню вёл в 404 — у врача не было ответа на вопрос
// «кто занимается сегодня и у кого пропуски».

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DayStatus } from '../api/types';
import { EmptyState, ErrorBox, Loading } from '../components/ui';
import { StatTile, TileGrid } from '../components/tiles';
import { useSchedule } from '../lib/useSchedule';
import { formatDate, formatPercent, isoDay } from '../lib/format';
import {
  buildScheduleOverview,
  scheduleCounts,
  weekBounds,
} from '../lib/workouts';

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

type Period = 'today' | 'week' | 'all';

export function SchedulePage() {
  const navigate = useNavigate();
  const { data, loading, error } = useSchedule();
  const [period, setPeriod] = useState<Period>('week');
  const [onlyMissed, setOnlyMissed] = useState(false);

  const today = isoDay(new Date());

  const rows = useMemo(() => {
    if (!data) return [];
    const options: { from?: string; to?: string; onlyMissed?: boolean } = {
      onlyMissed,
    };
    if (period === 'today') {
      options.from = today;
      options.to = today;
    } else if (period === 'week') {
      options.from = weekBounds(today).from;
      options.to = weekBounds(today).to;
    }
    return buildScheduleOverview(data, options);
  }, [data, period, onlyMissed, today]);

  const counts = useMemo(() => scheduleCounts(rows), [rows]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;

  return (
    <section>
      <div className="page-head">
        <h1>Расписание</h1>
        <p className="page-sub">
          Занятия всех пациентов: кто сегодня тренируется и у кого пропуски.
        </p>
      </div>

      <TileGrid>
        <StatTile
          icon="📋"
          label="Занятий в выборке"
          value={counts.total}
          sub={`впереди: ${counts.future}`}
        />
        <StatTile
          icon="✅"
          label="Выполнено"
          tone={counts.done > 0 ? 'good' : 'neutral'}
          value={counts.done}
        />
        <StatTile
          icon="🟡"
          label="Частично"
          tone={counts.partial > 0 ? 'warn' : 'neutral'}
          value={counts.partial}
        />
        <StatTile
          icon="🔴"
          label="Пропуски"
          tone={counts.missed > 0 ? 'bad' : 'neutral'}
          value={counts.missed}
        />
      </TileGrid>

      <div className="card filters-card">
        <label className="filter-field">
          <span>Период</span>
          <select
            className="inline-select"
            value={period}
            onChange={(e) => setPeriod(e.target.value as Period)}
          >
            <option value="today">Сегодня</option>
            <option value="week">Эта неделя</option>
            <option value="all">Все занятия</option>
          </select>
        </label>
        <label className="feedback-option">
          <input
            type="checkbox"
            checked={onlyMissed}
            onChange={(e) => setOnlyMissed(e.target.checked)}
          />
          Только пропуски
        </label>
        <span className="cell-secondary">
          Показано занятий: {rows.length}
        </span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Занятий нет"
          hint="Измените период или снимите фильтр «только пропуски»."
        />
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="table table-clickable">
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Время</th>
                  <th>Пациент</th>
                  <th>Занятие</th>
                  <th>Повторы</th>
                  <th>Статус</th>
                  <th aria-label="Детали" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={`${row.patient_id}-${row.planned_id}`}
                    onClick={() =>
                      navigate(
                        `/patients/${row.patient_id}/workouts/${row.planned_id}`,
                      )
                    }
                  >
                    <td>{formatDate(row.date)}</td>
                    <td className="td-number">
                      {row.time_of_day.slice(0, 5)}
                    </td>
                    <td>
                      <div className="cell-primary">{row.patient_name}</div>
                    </td>
                    <td>
                      <div className="cell-primary">{row.title}</div>
                    </td>
                    <td className="td-number">
                      {row.actual_reps} / {row.planned_reps}
                      {row.correct_ratio !== null && (
                        <div className="cell-secondary">
                          {formatPercent(row.correct_ratio)}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`chip chip-${STATUS_CHIP[row.status]}`}>
                        {STATUS_LABEL[row.status]}
                      </span>
                    </td>
                    <td className="td-link">
                      <Link
                        to={`/patients/${row.patient_id}/workouts/${row.planned_id}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        Детали →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
