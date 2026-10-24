// Форма 12. Детали тренировки пациента: карточки упражнений с метриками.

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth, useApi } from '../auth/AuthContext';
import type { ExerciseId, SessionDetail, WorkoutView } from '../api/types';
import { ExerciseInfoModal } from '../components/ExerciseInfoModal';
import { FeedbackForm } from '../components/FeedbackForm';
import { StatTile, TileGrid } from '../components/tiles';
import { ErrorBox, Loading, ScoreChip } from '../components/ui';
import { exerciseTitle, promptText } from '../lib/exercises';
import { formatDate, formatDuration, formatPercent } from '../lib/format';
import { avgCycleMs } from '../lib/workouts';
import { useAsync } from '../lib/useAsync';

export function PatientWorkoutPage() {
  const { plannedId = '' } = useParams();
  const { patientId } = useAuth();
  const api = useApi();
  const workoutsQuery = useAsync(
    () => (patientId ? api.workouts(patientId) : Promise.resolve([])),
    [api, patientId],
  );
  const [sessions, setSessions] = useState<SessionDetail[]>([]);

  const workout: WorkoutView | undefined = workoutsQuery.data?.find(
    (w) => w.planned_id === plannedId,
  );

  useEffect(() => {
    if (!workout) return;
    let cancelled = false;
    Promise.all(workout.session_ids.map((sid) => api.session(sid)))
      .then((list) => {
        if (!cancelled) setSessions(list);
      })
      .catch(() => {
        if (!cancelled) setSessions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [api, workout]);

  if (workoutsQuery.loading) return <Loading />;
  if (workoutsQuery.error) return <ErrorBox message={workoutsQuery.error} />;
  if (!workout) {
    return (
      <section>
        <Link className="back-link" to="/patient">
          ← Мои тренировки
        </Link>
        <ErrorBox message="Тренировка не найдена" />
      </section>
    );
  }

  const firstSession = sessions[0] ?? null;
  const feedbackMissing = firstSession ? !firstSession.feedback : false;

  return (
    <section>
      <Link className="back-link" to="/patient">
        ← Мои тренировки
      </Link>
      <div className="page-head">
        <h1>
          {formatDate(workout.date)} · {workout.time_of_day.slice(0, 5)}
        </h1>
        <p className="page-sub">{workout.title}</p>
      </div>

      <TileGrid>
        <StatTile
          icon="✅"
          label="Корректность"
          tone={
            workout.correct_ratio === null
              ? 'neutral'
              : workout.correct_ratio >= 0.8
                ? 'good'
                : workout.correct_ratio >= 0.5
                  ? 'warn'
                  : 'bad'
          }
          value={formatPercent(workout.correct_ratio)}
        />
        <StatTile
          icon="⏱"
          label="Время"
          value={formatDuration(workout.duration_ms)}
        />
        <StatTile icon="📅" label="Дата" value={formatDate(workout.date)} />
        <StatTile
          icon="📝"
          label="Опрос"
          value={
            !firstSession ? (
              // Тренировка ещё не выполнялась — отзыва быть не может.
              '—'
            ) : feedbackMissing ? (
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  document
                    .getElementById('feedback')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                Пройти →
              </button>
            ) : (
              'заполнен'
            )
          }
        />
      </TileGrid>

      {workout.exercises.map((exercise) => {
        const session = sessions.find((s) => s.id === exercise.session_id);
        const cycle = session ? avgCycleMs(session) : null;
        return (
          <ExerciseSummaryCard
            key={exercise.exercise_id}
            exerciseId={exercise.exercise_id}
            planned={exercise.planned_reps}
            actual={exercise.actual_reps}
            correct={exercise.correct_reps}
            durationMs={exercise.duration_ms}
            cycleMs={cycle}
            errors={session?.reps.flatMap((r) => r.errors) ?? []}
            sessionId={exercise.session_id}
          />
        );
      })}

      {firstSession && (
        <div id="feedback">
          <FeedbackForm
            sessionId={firstSession.id}
            initial={firstSession.feedback ?? null}
            api={api}
            readOnlyHint="После тренировки оцените самочувствие — это увидит врач."
            onSaved={(saved) => {
              setSessions((prev) =>
                prev.map((item) =>
                  item.id === firstSession.id
                    ? { ...item, feedback: saved }
                    : item,
                ),
              );
            }}
          />
        </div>
      )}

      <div className="actions-row">
        <Link
          className="btn btn-primary"
          to={`/patient/run/${workout.planned_id}`}
        >
          {workout.status === 'future' ? 'Начать тренировку' : 'Повторить тренировку'}
        </Link>
        <Link className="btn btn-ghost" to="/patient">
          К расписанию
        </Link>
      </div>
    </section>
  );
}

function ExerciseSummaryCard({
  exerciseId,
  planned,
  actual,
  correct,
  durationMs,
  cycleMs,
  errors,
  sessionId,
}: {
  exerciseId: ExerciseId;
  planned: number;
  actual: number;
  correct: number;
  durationMs: number;
  cycleMs: number | null;
  errors: string[];
  sessionId: string | null;
}) {
  const [showInfo, setShowInfo] = useState(false);
  const uniqueErrors = [...new Set(errors)];

  return (
    <div className="card">
      <div className="template-head">
        <h2>
          ⏱ {formatDuration(durationMs)} · {exerciseTitle(exerciseId)}
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => setShowInfo(true)}
        >
          Техника →
        </button>
      </div>
      <ul className="exercise-metric-list">
        <li>
          <span className="exercise-metric-key">Выполнение</span>
          <span>
            {actual > 0 ? '✓' : '—'} {correct}/{planned || actual}
          </span>
        </li>
        <li>
          <span className="exercise-metric-key">Ошибки</span>
          <span>
            {uniqueErrors.length === 0
              ? 'нет'
              : uniqueErrors
                  .map((key) => promptText(exerciseId, key))
                  .join('; ')}
          </span>
        </li>
        {cycleMs !== null && (
          <li>
            <span className="exercise-metric-key">Среднее время цикла</span>
            <span>{(cycleMs / 1000).toFixed(1)} сек</span>
          </li>
        )}
        <li>
          <span className="exercise-metric-key">Корректность</span>
          {/* Качество техники — доля зачтённых от фактических повторов,
              а не от плана: иначе недобор повторов выглядел как ошибки. */}
          <ScoreChip ratio={actual > 0 ? correct / actual : null} />
        </li>
      </ul>
      <div className="actions-row">
        {sessionId && (
          <Link
            className="btn btn-ghost btn-small"
            to={`/patient/sessions/${sessionId}`}
          >
            Детали повторов →
          </Link>
        )}
      </div>
      {showInfo && (
        <ExerciseInfoModal
          exerciseId={exerciseId}
          onClose={() => setShowInfo(false)}
        />
      )}
    </div>
  );
}
