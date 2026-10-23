// Форма 6. Обзор пациента: программа, плитки, динамика, замечания, графики.

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import type { ExerciseId } from '../api/types';
import { ErrorList } from '../components/ErrorList';
import { MiniTrendChart } from '../components/MiniTrendChart';
import { PageTabs } from '../components/PageTabs';
import { RepsByDayChart } from '../components/RepsByDayChart';
import { RomBySessionChart } from '../components/RomBySessionChart';
import { SessionsTable } from '../components/SessionsTable';
import { StatTile, TileGrid } from '../components/tiles';
import {
  EmptyState,
  ErrorBox,
  Loading,
  ProgressBar,
} from '../components/ui';
import {
  exercisesWithSessions,
  programCompletion,
  sessionTotals,
} from '../lib/aggregates';
import { exerciseTitle, metricLabel, primaryMetric } from '../lib/exercises';
import { formatDate, formatPercent, patientAge } from '../lib/format';
import { useAsync } from '../lib/useAsync';

/** Тональность корректности для плитки. */
function ratioTone(ratio: number | null): 'neutral' | 'good' | 'warn' | 'bad' {
  if (ratio === null) return 'neutral';
  if (ratio >= 0.8) return 'good';
  if (ratio >= 0.5) return 'warn';
  return 'bad';
}

export function PatientPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const { data, loading, error } = useAsync(() => api.patient(id), [api, id]);
  const cardQuery = useAsync(
    () => api.medicalCard(id).catch(() => null),
    [api, id],
  );
  const available = data ? exercisesWithSessions(data.sessions) : [];
  const [romExercise, setRomExercise] = useState<ExerciseId | null>(null);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;
  if (!data) return null;

  const { patient, sessions } = data;
  const card = cardQuery.data;
  const totals = sessionTotals(sessions);
  const completion = programCompletion(patient, sessions);
  const lostCount = sessions.reduce(
    (acc, s) => acc + s.summary.tracking_lost_count,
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
              {patient.birth_year
                ? patientAge(patient.birth_year)
                : 'возраст не указан'}
              {card?.diagnosis ? ` · ${card.diagnosis}` : ''}
              {card?.icd10 ? ` · ${card.icd10}` : ''}
            </p>
          </div>
          <Link
            className="btn btn-primary"
            to={`/patients/${patient.id}/program`}
          >
            {patient.program ? 'Изменить программу' : 'Назначить программу'}
          </Link>
        </div>
      </div>
      <PageTabs patientId={id} active="overview" />

      <div className="card">
        {patient.program ? (
          <>
            <div className="program-summary-head">
              <div>
                <div className="program-summary-title">
                  {patient.program.title}
                </div>
                <div className="cell-secondary">
                  Назначена {formatDate(patient.program.assigned_at)} ·{' '}
                  {patient.program.period_weeks}{' '}
                  {patient.program.period_weeks === 1 ? 'неделя' : 'недель'}
                </div>
              </div>
              <Link
                className="btn btn-ghost btn-small"
                to={`/patients/${id}/program`}
              >
                Перейти к программе →
              </Link>
            </div>
            <p className="program-summary-exercises">
              Упражнения:{' '}
              {patient.program.exercises
                .map((e) => exerciseTitle(e.exercise_id))
                .join(' · ')}
            </p>
            {completion && (
              <div className="program-total">
                <ProgressBar ratio={completion.ratio} />
                <span className="program-total-value">
                  {completion.done} из {completion.planned} сессий ·{' '}
                  {formatPercent(completion.ratio)}
                </span>
              </div>
            )}
          </>
        ) : (
          <p className="muted-note">
            Программа не назначена. Нажмите «Назначить программу», чтобы
            составить план занятий.
          </p>
        )}
      </div>

      <TileGrid>
        <StatTile
          icon="📊"
          label="Всего сессий"
          value={totals.sessions}
          sub={`повторов: ${totals.total_reps}`}
        />
        <StatTile
          icon="✅"
          label="Корректность"
          tone={ratioTone(totals.correct_ratio)}
          value={formatPercent(totals.correct_ratio)}
          sub={`${totals.correct_reps} из ${totals.total_reps}`}
        />
        <StatTile
          icon="🎯"
          label="Качество трекинга"
          value={formatPercent(totals.avg_tracked_ratio)}
          sub={`потерь позы: ${lostCount}`}
        />
      </TileGrid>

      {sessions.length === 0 ? (
        <EmptyState
          title="Сессий ещё нет"
          hint="Как только пациент выполнит первую тренировку в Android-приложении, здесь появится динамика."
        />
      ) : (
        <>
          <div className="card">
            <h2>Динамика последних 5 сессий</h2>
            <p className="card-note">Доля корректных повторов в каждой сессии.</p>
            <MiniTrendChart sessions={sessions} />
          </div>

          <div className="card">
            <h2>Частые замечания</h2>
            <ErrorList sessions={sessions} />
          </div>

          <div className="charts-grid">
            <div className="card">
              <h2>Корректные повторы по дням</h2>
              <p className="card-note">
                Последние 14 дней, включая дни без тренировок.
              </p>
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
                    {available.map((ex) => (
                      <option key={ex} value={ex}>
                        {exerciseTitle(ex)}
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
            <h2>История сессий</h2>
            <p className="card-note">
              Каждая сессия — одно упражнение. Итоги занятий — в разделе
              «Выполнение».
            </p>
            <SessionsTable sessions={sessions} />
          </div>
        </>
      )}
    </section>
  );
}