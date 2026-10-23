// Карточка тренировки (форма 11, 12): дата/время, упражнения, статус.

import { Link } from 'react-router-dom';
import type { WorkoutView } from '../api/types';
import { exerciseTitle } from '../lib/exercises';
import { formatDate, formatDuration } from '../lib/format';

const STATUS_TEXT: Record<WorkoutView['status'], string> = {
  done: '✓ Выполнено',
  partial: '◐ Частично',
  missed: '⊘ Не выполнено',
  future: '· Впереди',
};

export interface WorkoutCardProps {
  workout: WorkoutView;
  /** База для ссылки на детали: `/patient/workouts/:id`. */
  to: string;
  showTitle?: boolean;
}

export function WorkoutCard({ workout, to, showTitle = true }: WorkoutCardProps) {
  const planned = workout.planned_reps;
  const actual = workout.actual_reps;
  const minutes = Math.round(workout.duration_ms / 60_000);

  return (
    <div className={`workout-card workout-card--${workout.status}`}>
      <div className="workout-card-head">
        <div>
          <div className="workout-card-title">
            {formatDate(workout.date)}
            {showTitle && workout.title ? ` · ${workout.title}` : ''}
          </div>
          {workout.exercises.length > 0 && (
            <ul className="workout-card-exercises">
              {workout.exercises.map((exercise) => (
                <li key={exercise.exercise_id}>
                  <span>{exerciseTitle(exercise.exercise_id)}</span>{' '}
                  <span className="cell-secondary">
                    — {exercise.planned_reps} повт.
                    {exercise.has_session && exercise.actual_reps > 0
                      ? ` (факт ${exercise.actual_reps})`
                      : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <span
          className={
            'chip chip-' +
            (workout.status === 'done'
              ? 'good'
              : workout.status === 'partial'
                ? 'warn'
                : workout.status === 'missed'
                  ? 'bad'
                  : 'none')
          }
        >
          {STATUS_TEXT[workout.status]}
        </span>
      </div>
      <div className="workout-card-foot">
        <span>
          {workout.time_of_day.slice(0, 5)} · план {planned} · факт {actual}
          {minutes > 0 ? ` · ${formatDuration(workout.duration_ms)}` : ''}
        </span>
        <Link className="btn btn-ghost btn-small" to={to}>
          Подробнее →
        </Link>
      </div>
    </div>
  );
}
