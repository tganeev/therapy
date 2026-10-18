// История болезни: графики, замечания, все сессии с фильтрами.

import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import { ErrorList } from '../components/ErrorList';
import { PageTabs } from '../components/PageTabs';
import { RepsByDayChart } from '../components/RepsByDayChart';
import { RomBySessionChart } from '../components/RomBySessionChart';
import { SessionsTable } from '../components/SessionsTable';
import { EmptyState, ErrorBox, Loading } from '../components/ui';
import type { ExerciseId } from '../api/types';
import { exercisesWithSessions } from '../lib/aggregates';
import { exerciseTitle, metricLabel, primaryMetric } from '../lib/exercises';
import { useAsync } from '../lib/useAsync';

export function PatientHistoryPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const { data, loading, error } = useAsync(() => api.patient(id), [api, id]);
  const [exercise, setExercise] = useState<ExerciseId | 'all'>('all');

  const available = useMemo(
    () => (data ? exercisesWithSessions(data.sessions) : []),
    [data],
  );
  const filtered = useMemo(() => {
    if (!data) return [];
    return exercise === 'all'
      ? data.sessions
      : data.sessions.filter((s) => s.exercise_id === exercise);
  }, [data, exercise]);

  const romId: ExerciseId | null =
    exercise !== 'all'
      ? exercise
      : (available[0] ?? null);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;
  if (!data) return null;

  return (
    <section>
      <Link className="back-link" to="/patients">
        ← Пациенты
      </Link>
      <div className="page-head">
        <h1>{data.patient.full_name}</h1>
        <p className="page-sub">История болезни</p>
      </div>
      <PageTabs patientId={id} active="history" />

      {data.sessions.length === 0 ? (
        <EmptyState
          title="Сессий ещё нет"
          hint="Как только пациент выполнит первую тренировку, здесь появится динамика."
        />
      ) : (
        <>
          <div className="card filters-card">
            <label className="filter-field">
              <span>Упражнение</span>
              <select
                className="inline-select"
                value={exercise}
                onChange={(e) => setExercise(e.target.value as ExerciseId | 'all')}
              >
                <option value="all">Все ({data.sessions.length})</option>
                {available.map((ex) => (
                  <option key={ex} value={ex}>
                    {exerciseTitle(ex)}
                  </option>
                ))}
              </select>
            </label>
            <span className="cell-secondary">
              Показано сессий: {filtered.length}
            </span>
          </div>

          <div className="charts-grid">
            <div className="card">
              <h2>Корректные повторы по дням</h2>
              <p className="card-note">Последние 14 дней, включая дни без тренировок.</p>
              <RepsByDayChart sessions={filtered} />
            </div>
            <div className="card">
              <h2>ROM по сессиям</h2>
              {romId ? (
                <>
                  <p className="card-note">
                    {metricLabel(primaryMetric(romId).key)} — лучшее значение по повторам.
                  </p>
                  <RomBySessionChart sessions={filtered} exerciseId={romId} />
                </>
              ) : (
                <p className="muted-note">Нет данных по упражнениям.</p>
              )}
            </div>
          </div>

          <div className="card">
            <h2>Частые замечания</h2>
            <ErrorList sessions={filtered} />
          </div>

          <div className="card">
            <h2>Все сессии</h2>
            <SessionsTable sessions={filtered} />
          </div>
        </>
      )}
    </section>
  );
}