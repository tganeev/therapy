// Выполнение программы: план vs факт по дням, свёртка прошедших.

import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import { ErrorBox, EmptyState, Loading, ProgressBar, StatCard } from '../components/ui';
import { PageTabs } from '../components/PageTabs';
import { groupByDay, planFact, planFactByExercise } from '../lib/aggregates';
import { exerciseTitle } from '../lib/exercises';
import { formatDate, formatPercent } from '../lib/format';
import { useAsync } from '../lib/useAsync';

const STATUS_LABEL: Record<string, string> = {
  done: 'выполнено',
  partial: 'частично',
  missed: 'пропуск',
  future: 'впереди',
};

export function PatientProgressPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const patientQuery = useAsync(() => api.patient(id), [api, id]);
  const programQuery = useAsync(
    () => api.program(id).catch(() => null),
    [api, id],
  );
  const [showPast, setShowPast] = useState(false);

  const facts = useMemo(() => {
    if (!programQuery.data || !patientQuery.data) return [];
    return planFact(programQuery.data.planned_sessions, patientQuery.data.sessions);
  }, [programQuery.data, patientQuery.data]);

  const byExercise = useMemo(() => planFactByExercise(facts), [facts]);
  const days = useMemo(() => groupByDay(facts), [facts]);

  if (patientQuery.loading || programQuery.loading) return <Loading />;
  if (patientQuery.error) return <ErrorBox message={patientQuery.error} />;
  if (!patientQuery.data) return null;

  const past = facts.filter((f) => f.status !== 'future');
  const done = past.filter((f) => f.status === 'done').length;
  const ratio = past.length > 0 ? done / past.length : null;

  return (
    <section>
      <Link className="back-link" to="/patients">
        ← Пациенты
      </Link>
      <div className="page-head">
        <h1>{patientQuery.data.patient.full_name}</h1>
        <p className="page-sub">Выполнение программы</p>
      </div>
      <PageTabs patientId={id} active="progress" />

      {!programQuery.data ? (
        <EmptyState
          title="Программа не назначена"
          hint="Назначьте программу, чтобы видеть план и факт по дням."
        />
      ) : facts.length === 0 ? (
        <EmptyState title="В плане пока нет занятий" />
      ) : (
        <>
          <div className="stat-grid">
            <StatCard label="Плановых занятий" value={past.length} />
            <StatCard label="Выполнено" value={done} />
            <StatCard label="Выполнение">
              <span className={`chip chip-${ratio && ratio >= 0.8 ? 'good' : ratio && ratio >= 0.5 ? 'warn' : 'bad'}`}>
                {formatPercent(ratio)}
              </span>
            </StatCard>
            <StatCard label="Впереди" value={facts.length - past.length} />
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
                      const r = row.planned_reps > 0 ? row.actual_reps / row.planned_reps : 0;
                      return (
                        <tr key={row.exercise_id}>
                          <td className="cell-primary">{exerciseTitle(row.exercise_id)}</td>
                          <td>{row.sessions_done} из {row.sessions_planned}</td>
                          <td className="td-number">{row.planned_reps}</td>
                          <td className="td-number">{row.actual_reps}</td>
                          <td className="td-progress">
                            <div className="progress-line">
                              <ProgressBar ratio={Math.min(1, r)} />
                              <span className="progress-pct">{formatPercent(r)}</span>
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
              {days.map((group) => {
                const isPast = group.sessions.every((s) => s.status !== 'future');
                if (isPast && !showPast) {
                  return (
                    <li key={group.date} className="day-row day-row--collapsed">
                      <span className="cell-primary">{formatDate(group.date)}</span>
                      <span className="cell-secondary">
                        {group.sessions.map((s) => STATUS_LABEL[s.status]).join(' · ')}
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={group.date} className="day-group">
                    <div className="day-head">
                      <span className="cell-primary">{formatDate(group.date)}</span>
                    </div>
                    {group.sessions.map((fact) => (
                      <div key={fact.session.id} className={`day-session day-session--${fact.status}`}>
                        <div className="day-session-head">
                          <span>{fact.session.seq_no}. {fact.session.time_of_day.slice(0, 5)}</span>
                          <span className={`chip chip-${fact.status === 'done' ? 'good' : fact.status === 'partial' ? 'warn' : fact.status === 'missed' ? 'bad' : 'none'}`}>
                            {STATUS_LABEL[fact.status]}
                          </span>
                        </div>
                        <ul className="day-exercises">
                          {fact.exercises.map((ex) => (
                            <li key={ex.exercise_id}>
                              <span>{exerciseTitle(ex.exercise_id)}</span>
                              <span className="cell-secondary">
                                план {ex.planned_reps} · факт {ex.actual_reps}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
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