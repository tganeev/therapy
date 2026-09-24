// История сессий пациента.

import { Link } from 'react-router-dom';
import type { Session } from '../api/types';
import { exerciseTitle } from '../lib/exercises';
import { formatDateTime, formatDuration, formatPercent } from '../lib/format';
import { ScoreChip } from './ui';

export function SessionsTable({ sessions }: { sessions: Session[] }) {
  return (
    <div className="table-wrap">
      <table className="table table-clickable">
        <thead>
          <tr>
            <th>Дата и время</th>
            <th>Упражнение</th>
            <th>Повторы</th>
            <th>Корректность</th>
            <th>Трекинг</th>
            <th>Длительность</th>
            <th aria-label="Детали" />
          </tr>
        </thead>
        <tbody>
          {sessions.map((session) => (
            <tr key={session.id}>
              <td>{formatDateTime(session.started_at)}</td>
              <td>{exerciseTitle(session.exercise_id)}</td>
              <td>
                {session.summary.correct_reps} из {session.summary.total_reps}
              </td>
              <td>
                <ScoreChip ratio={session.summary.correct_ratio} />
              </td>
              <td>{formatPercent(session.summary.tracked_ratio)}</td>
              <td>{formatDuration(session.summary.duration_ms)}</td>
              <td className="td-link">
                <Link to={`/sessions/${session.id}`}>Детали →</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
