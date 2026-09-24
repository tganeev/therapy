// Хронология событий техники сессии.

import type { ExerciseId, TechniqueEvent } from '../api/types';
import { promptText } from '../lib/exercises';
import { formatDuration } from '../lib/format';

export function TechniqueTimeline({
  exerciseId,
  events,
}: {
  exerciseId: ExerciseId;
  events: TechniqueEvent[];
}) {
  if (events.length === 0) {
    return (
      <p className="muted-note">
        Событий техники нет. Подсказки срабатывают как предупреждения и не
        являются диагностикой.
      </p>
    );
  }
  return (
    <ul className="timeline">
      {events.map((event, i) => (
        <li key={`${event.t_ms}-${event.rule}-${i}`}>
          <span className="timeline-time">{formatDuration(event.t_ms)}</span>
          <span className="timeline-text">
            {promptText(exerciseId, event.prompt_key)}
          </span>
          <span className="chip chip-warn">предупреждение</span>
        </li>
      ))}
    </ul>
  );
}
