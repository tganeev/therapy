// Частые замечания по истории пациента: текст подсказки + счётчик + доля.

import type { Session } from '../api/types';
import { topErrors } from '../lib/aggregates';
import { promptText } from '../lib/exercises';

export function ErrorList({ sessions }: { sessions: Session[] }) {
  const errors = topErrors(sessions);
  if (errors.length === 0) {
    return (
      <p className="muted-note">
        Замечаний по технике не зафиксировано — все повторы зачтены.
      </p>
    );
  }
  const max = errors[0].count;
  return (
    <ul className="error-list">
      {errors.map(({ exerciseId, promptKey, count }) => (
        <li key={`${exerciseId}-${promptKey}`}>
          <div className="error-row">
            <span className="error-text">{promptText(exerciseId, promptKey)}</span>
            <span className="error-count">{count}</span>
          </div>
          <div className="error-bar">
            <div className="error-bar-fill" style={{ width: `${(count / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
