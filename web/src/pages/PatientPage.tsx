// Страница пациента: программа, итоги, графики, история сессий.

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import { ErrorList } from '../components/ErrorList';
import { RepsByDayChart } from '../components/RepsByDayChart';
import { RomBySessionChart } from '../components/RomBySessionChart';
import { PageTabs } from '../components/PageTabs';
import { SessionsTable } from '../components/SessionsTable';
import {
  EmptyState,
  ErrorBox,
  Loading,
  ProgressBar,
  ScoreChip,
  StatCard,
} from '../components/ui';
import type { ExerciseId } from '../api/types';
import {
  exercisesWithSessions,
  programCompletion,
  sessionTotals,
} from '../lib/aggregates';
import { exerciseTitle, metricLabel, primaryMetric } from '../lib/exercises';
import {
  formatDate,
  formatDuration,
  formatPercent,
  patientAge,
} from '../lib/format';
import { useAsync } from '../lib/useAsync';

export function PatientPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const { data, loading, error } = useAsync(() => api.patient(id), [api, id]);
  const available = data ? exercisesWithSessions(data.sessions) : [];
  const [romExercise, setRomExercise] = useState<ExerciseId | null>(null);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;
  if (!data) return null;

  const { patient, sessions } = data;
  const totals = sessionTotals(sessions);
  const completion = programCompletion(patient, sessions);
  const lostCount = sessions.reduce(
    (acc, s) => acc + s.summary.tracking_lost_count,
    0,
  );
  const totalDuration = sessions.reduce(
    (acc, s) => acc + s.summary.duration_ms,
    0,
  );
  const romExerciseId =
    romExercise && available.includes(romExercise)
      ? romExercise
      : (available[0] ?? null);

  return (
    <section>
      <Link className="back-link" to="/patients">
        ← Пациенты
      </Link>
      <div className="page-head">
        <div className="page-head-row">
          <div>
            <h1>{patient.full_name}</h1>
            <p className="page-sub">
              {patientAge(patient.birth_year)} ·{' '}
              {patient.program
                ? `${patient.program.title} · назначена ${formatDate(patient.program.assigned_at)}`
                : 'программа не назначена'}
            </p>
          </div>
          <Link className="btn btn-primary" to={`/patients/${patient.id}/program`}>
            {patient.program ? 'Изменить программу' : 'Назначить программу'}
          </Link>
        </div>
      </div>
      <PageTabs patientId={id} active="overview" />

      <div className="stat-grid">
        <StatCard
          label="Сессий"
          value={totals.sessions}
          sub={`общая длительность ${formatDuration(totalDuration)}`}
        />
        <StatCard
          label="Повторы"
          value={`${totals.correct_reps} / ${totals.total_reps}`}
          sub="корректных из всех выполненных"
        />
        <StatCard label="Корректность">
          <ScoreChip ratio={totals.correct_ratio} />
        </StatCard>
        <StatCard
          label="Качество трекинга"
          value={formatPercent(totals.avg_tracked_ratio)}
          sub={`потерь позы: ${lostCount}`}
        />
      </div>

      {patient.program && (
        <div className="card">
          <h2>Выполнение программы</h2>
          {completion ? (
            <>
              <div className="program-total">
                <ProgressBar ratio={completion.ratio} />
                <span className="program-total-value">
                  {completion.done} из {completion.planned} сессий ·{' '}
                  {formatPercent(completion.ratio)}
                </span>
              </div>
              <ul className="program-list">
                {patient.program.exercises.map((exercise) => {
                  const done = sessions.filter(
                    (s) => s.exercise_id === exercise.exercise_id,
                  ).length;
                  const elapsedDays = Math.max(
                    1,
                    Math.ceil(
                      (Date.now() -
                        new Date(
                          `${patient.program!.assigned_at}T00:00:00`,
                        ).getTime()) /
                        86_400_000,
                    ),
                  );
                  const planned = Math.min(
                    exercise.sessions_per_week *
                      Math.ceil(elapsedDays / 7),
                    exercise.sessions_per_week *
                      patient.program!.period_weeks,
                  );
                  return (
                    <li key={exercise.exercise_id}>
                      <div className="program-row">
                        <span className="cell-primary">
                          {exerciseTitle(exercise.exercise_id)}
                        </span>
                        <span className="cell-secondary">
                          {done} из {planned} сессий · цель{' '}
                          {exercise.target_reps} повторов/сессию
                        </span>
                      </div>
                      <ProgressBar
                        ratio={planned > 0 ? Math.min(1, done / planned) : null}
                      />
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="muted-note">Программа назначена, период ещё не начался.</p>
          )}
        </div>
      )}

      {sessions.length === 0 ? (
        <EmptyState
          title="Сессий ещё нет"
          hint="Как только пациент выполнит первую тренировку в Android-приложении, здесь появится динамика."
        />
      ) : (
        <>
          <div className="charts-grid">
            <div className="card">
              <h2>Корректные повторы по дням</h2>
              <p className="card-note">Последние 14 дней, включая дни без тренировок.</p>
              <RepsByDayChart sessions={sessions} />
            </div>
            <div className="card">
              <h2>
                ROM по сессиям
                {available.length > 1 && (
                  <select
                    className="chart-select"
                    value={romExerciseId ?? undefined}
                    onChange={(e) => setRomExercise(e.target.value as ExerciseId)}
                  >
                    {available.map((id) => (
                      <option key={id} value={id}>
                        {exerciseTitle(id)}
                      </option>
                    ))}
                  </select>
                )}
              </h2>
              {romExerciseId ? (
                <>
                  <p className="card-note">
                    {metricLabel(primaryMetric(romExerciseId).key)} — лучшее
                    значение по повторам сессии.
                  </p>
                  <RomBySessionChart
                    sessions={sessions}
                    exerciseId={romExerciseId}
                  />
                </>
              ) : (
                <p className="muted-note">Нет данных по упражнениям.</p>
              )}
            </div>
          </div>

          <div className="card">
            <h2>Частые замечания</h2>
            <ErrorList sessions={sessions} />
          </div>

          <div className="card">
            <h2>История сессий</h2>
            <SessionsTable sessions={sessions} />
          </div>
        </>
      )}
    </section>
  );
}
