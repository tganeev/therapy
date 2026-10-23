// Форма 4. Таблица пациентов: последняя сессия, корректность, выполнение.

import { useNavigate } from 'react-router-dom';
import type { PatientOverview } from '../api/types';
import { exerciseTitle } from '../lib/exercises';
import {
  daysAgoText,
  daysBetween,
  formatPercent,
  isoDay,
  patientAge,
} from '../lib/format';
import { ProgressBar, ScoreChip, StaleDot } from './ui';

/** Порог «давно не занимался» — 7 дней без сессий при активной программе. */
export const STALE_DAYS = 7;

export function PatientsTable({ rows }: { rows: PatientOverview[] }) {
  const navigate = useNavigate();
  const today = isoDay(new Date());

  return (
    <div className="table-wrap">
      <table className="table table-clickable">
        <thead>
          <tr>
            <th>Пациент</th>
            <th>Программа</th>
            <th>Последняя сессия</th>
            <th>Корректность</th>
            <th className="th-progress">Выполнение программы</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(
            ({ patient, last_session: last, totals, program_completion }) => {
              const stale =
                last !== null &&
                patient.program !== null &&
                daysBetween(last.started_at, today) > STALE_DAYS;
              return (
                <tr
                  key={patient.id}
                  onClick={() => navigate(`/patients/${patient.id}`)}
                >
                  <td>
                    <div className="cell-primary">
                      {patient.full_name}
                      {stale && <StaleDot title="Нет занятий более 7 дней" />}
                    </div>
                    <div className="cell-secondary">
                      {patient.birth_year
                        ? `${patientAge(patient.birth_year)} · `
                        : ''}
                      ID {patient.id}
                    </div>
                  </td>
                  <td>
                    <div className="cell-primary">
                      {patient.program?.title ?? '—'}
                    </div>
                    {patient.program && (
                      <div className="cell-secondary">
                        {patient.program.exercises
                          .map((e) => exerciseTitle(e.exercise_id))
                          .join(' · ')}
                      </div>
                    )}
                  </td>
                  <td>
                    {last ? (
                      <>
                        <div className="cell-primary">
                          {daysAgoText(last.started_at)}
                          {last.summary.correct_ratio !== null && (
                            <>
                              {' · '}
                              {formatPercent(last.summary.correct_ratio)}
                            </>
                          )}
                        </div>
                        <div className="cell-secondary">
                          {exerciseTitle(last.exercise_id)} ·{' '}
                          {last.summary.correct_reps} из{' '}
                          {last.summary.total_reps} повторов
                        </div>
                      </>
                    ) : (
                      <div className="cell-secondary">Сессий ещё не было</div>
                    )}
                  </td>
                  <td>
                    <ScoreChip ratio={totals.correct_ratio} />
                    <div className="cell-secondary">
                      {totals.correct_reps} из {totals.total_reps} ·{' '}
                      {totals.sessions}{' '}
                      {totals.sessions === 1 ? 'сессия' : 'сессий'}
                    </div>
                  </td>
                  <td className="td-progress">
                    {program_completion === null ? (
                      <span className="cell-secondary">программы нет</span>
                    ) : (
                      <div className="progress-line">
                        <ProgressBar ratio={program_completion} />
                        <span className="progress-pct">
                          {formatPercent(program_completion)}
                        </span>
                      </div>
                    )}
                  </td>
                </tr>
              );
            },
          )}
        </tbody>
      </table>
    </div>
  );
}