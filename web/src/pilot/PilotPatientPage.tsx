import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorBox, Loading } from '../components/ui';
import { useAsync } from '../lib/useAsync';
import { formatDuration, formatRuDate } from './duration';
import { formatPercent } from '../lib/format';
import { completionPercent, SLOTS } from './programSettings';
import { MonthCalendar } from './MonthCalendar';
import { usePilotApi } from './usePilotApi';
import type { PilotSession } from './types';

function monthRange(month: Date): { from: string; to: string } {
  const from = new Date(month.getFullYear(), month.getMonth(), 1);
  const to = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const iso = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };
  return { from: iso(from), to: iso(to) };
}

function todayIso(): string {
  const date = new Date();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function slotLabel(session: PilotSession): string {
  const slot = SLOTS.find(({ key }) => key === session.slot);
  const emoji = session.slot === 'morning' ? '🌅' : session.slot === 'day' ? '☀️' : '🌇';
  return `${emoji} ${slot?.title ?? 'Вечер'}`;
}

function timeCell(session: PilotSession, today: string): string {
  if (session.status === 'COMPLETED') return formatDuration(session.duration_seconds);
  return session.date < today ? 'Пропущено' : 'Запланировано';
}

export function PilotPatientPage() {
  const { id = '' } = useParams();
  const api = usePilotApi();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const range = monthRange(month);
  const currentMonth = monthRange(new Date());
  const today = todayIso();

  const patientQuery = useAsync(() => api.patient(id), [api, id]);
  // История — от старта программы, а не только текущий месяц. Календарь
  // сам выбирает нужный месяц из полученного диапазона.
  const programStart = patientQuery.data?.program?.assigned_at;
  const from = programStart && programStart < range.from ? programStart : range.from;
  const to = range.to > currentMonth.to ? range.to : currentMonth.to;
  const sessionsQuery = useAsync(
    () => api.sessions(id, from, to),
    [api, id, from, to],
  );

  const allSessions = useMemo(
    () =>
      [...(sessionsQuery.data ?? [])].sort((a, b) => {
        const byDate = b.date.localeCompare(a.date);
        if (byDate !== 0) return byDate;
        const order = (slot: PilotSession['slot']) =>
          SLOTS.findIndex(({ key }) => key === slot);
        return order(a.slot) - order(b.slot);
      }),
    [sessionsQuery.data],
  );
  const historySessions = useMemo(
    () => allSessions.filter((session) => session.date <= today),
    [allSessions, today],
  );

  if (patientQuery.loading) return <Loading />;
  if (patientQuery.error) return <ErrorBox message={patientQuery.error} />;
  if (!patientQuery.data) return <ErrorBox message="Пациент не найден" />;
  const patient = patientQuery.data;

  return (
    <section>
      <Link className="back-link" to="/patients">← Пациенты</Link>
      <div className="page-head">
        <div className="page-head-row">
          <div>
            <h1>{patient.full_name}</h1>
            <p className="page-sub">
              {patient.program
                ? `Программа: ${patient.program.title}, назначена ${formatRuDate(patient.program.assigned_at)} · Выполнение: ${formatPercent(patient.program_completion)}`
                : 'Программа ещё не назначена'}
            </p>
          </div>
          <Link className="btn btn-primary" to={`/patients/${patient.id}/program`}>
            {patient.program ? 'Переназначить программу' : 'Назначить программу'}
          </Link>
        </div>
      </div>

      <div className="card">
        <div className="pilot-card-head">
          <div>
            <h2>Календарь выполнения</h2>
            <p className="card-note">У — утро, Д — день, В — вечер. Наведите на маркер, чтобы увидеть время.</p>
          </div>
        </div>
        {sessionsQuery.loading ? <Loading /> : <MonthCalendar month={month} sessions={allSessions} onMonthChange={setMonth} />}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>История выполнения</h2>
        {sessionsQuery.loading && <Loading />}
        {sessionsQuery.error && <ErrorBox message={sessionsQuery.error} />}
        {!sessionsQuery.loading && !sessionsQuery.error && historySessions.length === 0 && (
          <div className="empty-state">
            <div className="empty-title">Пациент еще не приступал к выполнению программы</div>
            <div className="empty-hint">После первого занятия здесь появятся время, давление, пульс и процент выполнения.</div>
          </div>
        )}
        {historySessions.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Дата</th>
                  <th>Комплекс</th>
                  <th>Время</th>
                  <th>Давление</th>
                  <th>Пульс</th>
                  <th>Выполнение</th>
                </tr>
              </thead>
              <tbody>
                {historySessions.map((session) => {
                  const completed = session.status === 'COMPLETED';
                  const missed = !completed && session.date < today;
                  return (
                    <tr key={session.id} className={missed ? 'pilot-row--missed' : ''}>
                      <td>{formatRuDate(session.date)}</td>
                      <td>{slotLabel(session)}</td>
                      <td className={completed ? 'pilot-time' : 'cell-secondary'}>
                        {timeCell(session, today)}
                      </td>
                      <td>{completed && session.systolic && session.diastolic ? `${session.systolic}/${session.diastolic}` : '—'}</td>
                      <td>{completed && session.pulse ? session.pulse : '—'}</td>
                      <td>
                        {completed
                          ? formatPercent(completionPercent(session.reps_done, session.reps_plan))
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
