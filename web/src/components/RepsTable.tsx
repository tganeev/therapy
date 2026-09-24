// Таблица повторов сессии: корректность, длительность, метрики, замечания.

import type { ExerciseId, RepEvent } from '../api/types';
import { metricLabel, promptText } from '../lib/exercises';
import { formatDuration } from '../lib/format';

export function RepsTable({
  exerciseId,
  reps,
}: {
  exerciseId: ExerciseId;
  reps: RepEvent[];
}) {
  const metricKeys = [...new Set(reps.flatMap((r) => Object.keys(r.metrics)))];
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>№</th>
            <th>Начало</th>
            <th>Длительность</th>
            <th>Зачёт</th>
            {metricKeys.map((key) => (
              <th key={key}>{metricLabel(key)}</th>
            ))}
            <th>Замечание</th>
          </tr>
        </thead>
        <tbody>
          {reps.map((rep) => (
            <tr key={rep.rep} className={rep.correct ? '' : 'row-incorrect'}>
              <td>{rep.rep}</td>
              <td>{formatDuration(rep.t_start_ms)}</td>
              <td>
                {formatDuration(rep.t_end_ms - rep.t_start_ms)}
              </td>
              <td>
                <span className={`chip chip-${rep.correct ? 'good' : 'warn'}`}>
                  {rep.correct ? 'зачтён' : 'не зачтён'}
                </span>
              </td>
              {metricKeys.map((key) => (
                <td key={key} className="td-number">
                  {rep.metrics[key] === undefined
                    ? '—'
                    : Math.round(rep.metrics[key] * 10) / 10}
                </td>
              ))}
              <td className="td-note">
                {rep.errors.length > 0
                  ? rep.errors.map((key) => promptText(exerciseId, key)).join('; ')
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
