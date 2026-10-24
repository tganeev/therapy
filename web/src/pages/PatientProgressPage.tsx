// Форма 9. Выполнение программы: плитки, прогресс, план и факт по дням.

import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import type { DayStatus } from '../api/types';
import { PageTabs } from '../components/PageTabs';
import { StatTile, TileGrid } from '../components/tiles';
import { EmptyState, ErrorBox, Loading, ProgressBar } from '../components/ui';
import { exerciseTitle } from '../lib/exercises';
import { formatDate, formatPercent } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { workoutTotals } from '../lib/workouts';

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

export function PatientProgressPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const patientQuery = useAsync(() => api.patient(id), [api, id]);
  const workoutsQuery = useAsync(() => api.workouts(id), [api, id]);
  const [showPast, setShowPast] = useState(true);

  const workouts = workoutsQuery.data ?? [];
  const totals = workoutTotals(workouts);

  const past = useMemo(
    () => workouts.filter((w) => w.status !== 'future'),
    [workouts],
  );
  const doneCount = past.filter((w) => w.status === 'done').length;
  const ratio = past.length > 0 ? doneCount / past.length : null;
  const future = workouts.length - past.length;

  const byExercise = useMemo(() => {
    const map = new Map<
      string,
      {
        planned: number;
        actual: number;
        sessionsPlanned: number;
        sessionsDone: number;
      }
    >();
    for (const workout of past) {
      for (const exercise of workout.exercises) {
        const row = map.get(exercise.exercise_id) ?? {
          planned: 0,
          actual: 0,
          sessionsPlanned: 0,
          sessionsDone: 0,
        };
        row.planned += exercise.planned_reps;
        row.actual += exercise.actual_reps;
        row.sessionsPlanned += 1;
        if (exercise.has_session) row.sessionsDone += 1;
        map.set(exercise.exercise_id, row);
      }
    }
    return [...map.entries()]
      .map(([exerciseId, row]) => ({ exerciseId, ...row }))
      .sort((a, b) => a.exerciseId.localeCompare(b.exerciseId));
  }, [past]);

  if (patientQuery.loading || workoutsQuery.loading) return <Loading />;
  if (patientQuery.error) return <ErrorBox message={patientQuery.error} />;
  if (workoutsQuery.error) return <ErrorBox message={workoutsQuery.error} />;
  if (!patientQuery.data) return null;

  const patient = patientQuery.data.patient;

  return (
    <section>
      <Link className="back-link" to="/patients">
        ← Пациенты
      </Link>
      <div className="page-head">
        <h1>{patient.full_name}</h1>
        <p className="page-sub">Выполнение программы</p>
      </div>
      <PageTabs patientId={id} active="progress" />

      {workouts.length === 0 ? (
        <EmptyState
          title="Программа не назначена"
          hint="Назначьте программу, чтобы видеть план и факт по дням."
        />
      ) : (
        <>
          <TileGrid>
            <StatTile
              icon="📋"
              label="Плановых занятий"
              value={workouts.length}
              sub={`прошедших: ${past.length}`}
            />
            <StatTile
              icon="✅"
              label="Выполнено"
              tone="good"
              value={doneCount}
              sub={`повторов: ${totals.reps}`}
            />
            <StatTile
              icon="📈"
              label="Выполнение"
              tone={
                ratio === null
                  ? 'neutral'
                  : ratio >= 0.8
                    ? 'good'
                    : ratio >= 0.5
                      ? 'warn'
                      : 'bad'
              }
              value={formatPercent(ratio)}
              sub={`${doneCount} из ${past.length} занятий`}
            />
            <StatTile
              icon="⏳"
              label="Впереди"
              value={future}
              // Раньше в подписи была суммарная длительность выполненных
              // занятий — к «Впереди» она отношения не имеет.
              sub={`всего занятий: ${workouts.length}`}
            />
          </TileGrid>

          <div className="card">
            <h2>Прогресс всей программы</h2>
            <div className="program-total">
              <ProgressBar ratio={ratio} />
              <span className="program-total-value">
                {doneCount} из {past.length} занятий · {formatPercent(ratio)}
              </span>
            </div>
          </div>

          {byExercise.length > 0 && (
            <div className="card">
              <h2>План и факт по упражнениям</h2>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Упражнение</th>
                      <th>Занятий</th>
                      <th>Повторов план</th>
                      <th>Повторов факт</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {byExercise.map((row) => {
                      const r = row.planned > 0 ? row.actual / row.planned : 0;
                      return (
                        <tr key={row.exerciseId}>
                          <td className="cell-primary">
                            {exerciseTitle(row.exerciseId)}
                          </td>
                          <td>
                            {row.sessionsDone} из {row.sessionsPlanned}
                          </td>
                          <td className="td-number">{row.planned}</td>
                          <td className="td-number">{row.actual}</td>
                          <td className="td-progress">
                            <div className="progress-line">
                              <ProgressBar ratio={Math.min(1, r)} />
                              <span className="progress-pct">
                                {formatPercent(r)}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="card">
            <div className="template-head">
              <h2>План по дням</h2>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => setShowPast((v) => !v)}
              >
                {showPast ? 'Свернуть прошедшие' : 'Показать прошедшие'}
              </button>
            </div>
            <ul className="days-list">
              {workouts.map((workout) => {
                const isPast = workout.status !== 'future';
                if (isPast && !showPast) {
                  return (
                    <li key={workout.planned_id} className="day-row">
                      <span className="cell-primary">
                        {formatDate(workout.date)} ·{' '}
                        {workout.time_of_day.slice(0, 5)}
                      </span>
                      <span
                        className={`chip chip-${STATUS_CHIP[workout.status]}`}
                      >
                        {STATUS_LABEL[workout.status]}
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={workout.planned_id} className="day-group">
                    <div className="day-head">
                      {workout.seq_no}. {formatDate(workout.date)} ·{' '}
                      {workout.time_of_day.slice(0, 5)} · {workout.title}
                      <span
                        className={`chip chip-${STATUS_CHIP[workout.status]}`}
                        style={{ marginLeft: 10 }}
                      >
                        {STATUS_LABEL[workout.status]}
                      </span>
                    </div>
                    <div className="day-session">
                      <ul className="day-exercises">
                        {workout.exercises.map((exercise) => (
                          <li key={exercise.exercise_id}>
                            <span>{exerciseTitle(exercise.exercise_id)}</span>
                            <span className="cell-secondary">
                              план {exercise.planned_reps} · факт{' '}
                              {exercise.actual_reps}
                              {exercise.correct_ratio !== null
                                ? ` · ${formatPercent(exercise.correct_ratio)}`
                                : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <div className="actions-row" style={{ marginTop: 8 }}>
                        <Link
                          className="btn btn-ghost btn-small"
                          to={`/patients/${id}/workouts/${workout.planned_id}`}
                        >
                          Детали занятия →
                        </Link>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
