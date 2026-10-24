// Форма 4. Таблица пациентов: последняя сессия, корректность, выполнение.

import { useNavigate } from 'react-router-dom';
import type { MedicalCard, PatientOverview } from '../api/types';
import { exerciseTitle } from '../lib/exercises';
import { shortDiagnosis } from '../lib/useMedicalCards';
import {
  ATTENTION_TONE,
  attentionSignals,
} from '../lib/attention';
import {
  daysAgoText,
  formatPercent,
  isoDay,
  patientAge,
  pluralRu,
} from '../lib/format';
import { ProgressBar, ScoreChip } from './ui';

export function PatientsTable({
  rows,
  cards,
}: {
  rows: PatientOverview[];
  /** Медкарты по id пациента: диагноз и МКБ-10 (может быть не загружено). */
  cards?: Map<string, MedicalCard>;
}) {
  const navigate = useNavigate();
  const today = isoDay(new Date());

  return (
    <div className="table-wrap">
      <table className="table table-clickable">
        <thead>
          <tr>
            <th>Пациент</th>
            <th>Диагноз</th>
            <th>Программа</th>
            <th>Последняя сессия</th>
            <th>Корректность</th>
            <th className="th-progress">Выполнение программы</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(
            (row) => {
              const { patient, last_session: last, totals, program_completion } = row;
              const signals = attentionSignals(row, today);
              return (
                <tr
                  key={patient.id}
                  tabIndex={0}
                  onClick={() => navigate(`/patients/${patient.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      navigate(`/patients/${patient.id}`);
                    }
                  }}
                >
                  <td>
                    <div className="cell-primary">{patient.full_name}</div>
                    <div className="cell-secondary">
                      {patient.birth_year
                        ? `${patientAge(patient.birth_year)} · `
                        : ''}
                      ID {patient.id}
                    </div>
                    {signals.length > 0 && (
                      <div className="row-signals">
                        {signals.map((signal) => (
                          <span
                            key={signal.kind}
                            className={`signal-chip signal-chip--${ATTENTION_TONE[signal.kind]}`}
                            title={signal.detail}
                          >
                            {signal.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    {(() => {
                      const card = cards?.get(patient.id);
                      if (!card || (!card.diagnosis && !card.icd10)) {
                        return <span className="cell-secondary">—</span>;
                      }
                      return (
                        <>
                          {card.diagnosis && (
                            <div className="cell-primary">
                              {shortDiagnosis(card.diagnosis)}
                            </div>
                          )}
                          {card.icd10 && (
                            <div className="cell-secondary">
                              МКБ-10: {card.icd10}
                            </div>
                          )}
                        </>
                      );
                    })()}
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
                      {pluralRu(totals.sessions, 'сессия', 'сессии', 'сессий')}
                    </div>
                  </td>
                  <td className="td-progress">
                    {program_completion === null ? (
                      <span className="cell-secondary">
                        {patient.program ? 'нет данных' : 'программы нет'}
                      </span>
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