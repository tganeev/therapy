// Частые замечания по истории пациента: текст подсказки, счётчик, доля
// от всех повторов упражнения и грубая оценка интенсивности.
// Раньше был просто счётчик — «18» без контекста ничего не значило.

import type { Session } from '../api/types';
import { errorInsights } from '../lib/insights';
import { promptText } from '../lib/exercises';
import { formatPercent } from '../lib/format';

const INTENSITY_TONE: Record<
  'часто' | 'заметно' | 'редко',
  'bad' | 'warn' | 'none'
> = {
  часто: 'bad',
  заметно: 'warn',
  редко: 'none',
};

export function ErrorList({ sessions }: { sessions: Session[] }) {
  const errors = errorInsights(sessions);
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
      {errors.map((row) => {
        const tone = INTENSITY_TONE[row.intensity];
        return (
          <li key={`${row.exerciseId}-${row.promptKey}`}>
            <div className="error-row">
              <span className="error-text">
                {promptText(row.exerciseId, row.promptKey)}
              </span>
              <span className="error-count">
                {row.count}
                {row.totalReps > 0 && (
                  <span className="error-share">
                    {' '}
                    из {row.totalReps} ({formatPercent(row.share)})
                  </span>
                )}
                <span className={`signal-chip signal-chip--${tone === 'none' ? 'warn' : tone}`} style={{ marginLeft: 8 }}>
                  {row.intensity}
                </span>
              </span>
            </div>
            <div className="error-bar">
              <div
                className={`error-bar-fill error-bar-fill--${tone}`}
                style={{ width: `${(row.count / max) * 100}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
