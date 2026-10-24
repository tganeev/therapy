// Форма 10. Детали занятия: упражнения, повторы, события техники, отзыв.

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import type { SessionDetail, WorkoutView } from '../api/types';
import { Accordion } from '../components/Accordion';
import { FeedbackForm } from '../components/FeedbackForm';
import { PageTabs } from '../components/PageTabs';
import { RepsTable } from '../components/RepsTable';
import { TechniqueTimeline } from '../components/TechniqueTimeline';
import { StatTile, TileGrid } from '../components/tiles';
import { ErrorBox, Loading, ScoreChip } from '../components/ui';
import { exerciseTitle } from '../lib/exercises';
import { formatDate, formatDuration, formatPercent } from '../lib/format';
import { useAsync } from '../lib/useAsync';

export function WorkoutDetailsPage() {
  const { id = '', plannedId = '' } = useParams();
  const api = useApi();

  const workoutsQuery = useAsync(() => api.workouts(id), [api, id]);
  const [sessions, setSessions] = useState<SessionDetail[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const workout: WorkoutView | undefined = workoutsQuery.data?.find(
    (w) => w.planned_id === plannedId,
  );

  useEffect(() => {
    if (!workout) return;
    let cancelled = false;
    setLoadingDetails(true);
    Promise.all(workout.session_ids.map((sid) => api.session(sid)))
      .then((list) => {
        if (!cancelled) setSessions(list);
      })
      .catch(() => {
        if (!cancelled) setSessions([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetails(false);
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
        <Link className="back-link" to={`/patients/${id}/progress`}>
          ← К выполнению
        </Link>
        <ErrorBox message="Занятие не найдено" />
      </section>
    );
  }

  const firstSession = sessions[0];
  const feedback = firstSession?.feedback ?? null;

  return (
    <section>
      <Link className="back-link" to={`/patients/${id}/progress`}>
        ← К выполнению
      </Link>
      <div className="page-head">
        <h1>
          Занятие: {formatDate(workout.date)}, {workout.time_of_day.slice(0, 5)}
        </h1>
        <p className="page-sub">
          {workout.title} · Android ·{' '}
          {workout.status === 'done'
            ? 'завершено'
            : workout.status === 'partial'
              ? 'выполнено частично'
              : workout.status === 'missed'
                ? 'пропущено'
                : 'впереди'}
        </p>
      </div>
      <PageTabs patientId={id} active="progress" />

      <TileGrid>
        <StatTile
          icon="🏋️"
          label="Упражнений"
          value={workout.exercises.length}
          sub={`с сессиями: ${workout.exercises.filter((e) => e.has_session).length}`}
        />
        <StatTile
          icon="🔢"
          label="Всего повторов"
          value={workout.actual_reps}
          sub={`план: ${workout.planned_reps}`}
        />
        <StatTile icon="✅" label="Корректность">
          <ScoreChip ratio={workout.correct_ratio} />
        </StatTile>
        <StatTile
          icon="⏱"
          label="Длительность занятия"
          value={formatDuration(workout.duration_ms)}
          sub={`факт: ${formatPercent(workout.correct_ratio)}`}
        />
      </TileGrid>

      <div className="card">
        <h2>Упражнения</h2>
        {loadingDetails && <p className="muted-note">Загружаем повторы…</p>}
        {workout.exercises.map((exercise) => {
          const session = sessions.find(
            (s) => s.id === exercise.session_id,
          );
          const meta = (
            <>
              {exercise.has_session ? (
                <>
                  {formatDuration(exercise.duration_ms)} · {exercise.correct_reps}{' '}
                  из {exercise.actual_reps} ·{' '}
                  {formatPercent(exercise.correct_ratio)}
                </>
              ) : (
                'нет данных'
              )}
            </>
          );
          return (
            <Accordion
              key={`${workout.planned_id}-${exercise.exercise_id}`}
              defaultOpen={workout.exercises.length === 1}
              header={
                <>
                  {exerciseTitle(exercise.exercise_id)}
                  <span className="cell-secondary" style={{ marginLeft: 8 }}>
                    план {exercise.planned_reps} · факт {exercise.actual_reps}
                  </span>
                </>
              }
              meta={meta}
            >
              {session ? (
                <>
                  <RepsTable
                    exerciseId={session.exercise_id}
                    reps={session.reps}
                  />
                  <h2 style={{ marginTop: 16 }}>События техники</h2>
                  <TechniqueTimeline
                    exerciseId={session.exercise_id}
                    events={session.technique_events}
                  />
                  <div className="actions-row" style={{ marginTop: 12 }}>
                    <Link
                      className="btn btn-ghost btn-small"
                      to={`/sessions/${session.id}`}
                    >
                      Детали упражнения →
                    </Link>
                  </div>
                </>
              ) : (
                <p className="muted-note">
                  По этому упражнению в занятии не было выполненных повторов.
                </p>
              )}
            </Accordion>
          );
        })}
      </div>

      {firstSession && (
        <FeedbackForm
          sessionId={firstSession.id}
          initial={feedback}
          api={api}
          readOnlyHint="Пациент ещё не заполнил отзыв о занятии."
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
      )}
    </section>
  );
}
