import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ErrorBox, Loading } from '../components/ui';
import { useAsync } from '../lib/useAsync';
import { formatDuration, formatRuDate } from './duration';
import { formatPercent } from '../lib/format';
import { completionPercent, normalizeSettings, SLOTS } from './programSettings';
import { PilotHistoryChart } from './PilotHistoryChart';
import type { ChartMetric } from './chartData';
import { usePilotApi } from './usePilotApi';
import type { PilotSession, Slot } from './types';

function isoDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayIso(): string {
  return isoDay(new Date());
}

function daysBeforeIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return isoDay(date);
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
  const [metric, setMetric] = useState<ChartMetric>('time');
  const [selectedSlots, setSelectedSlots] = useState<Slot[]>(() => SLOTS.map(({ key }) => key));
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const today = todayIso();

  const patientQuery = useAsync(() => api.patient(id), [api, id]);
  const programStart = patientQuery.data?.program?.assigned_at;
  const programEnd = useMemo(() => {
    const program = patientQuery.data?.program;
    if (!program?.assigned_at) return today;
    const settings = normalizeSettings(program.settings);
    const end = new Date(`${program.assigned_at}T12:00:00`);
    end.setDate(end.getDate() + Math.max(1, settings.duration_days) - 1);
    const endIso = isoDay(end);
    return endIso > today ? endIso : today;
  }, [patientQuery.data?.program, today]);
  const from = programStart && programStart < today ? programStart : daysBeforeIso(30);
  const to = programEnd;
  const sessionsQuery = useAsync(() => api.sessions(id, from, to), [api, id, from, to]);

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
    () => allSessions.filter((session) => session.status === 'COMPLETED' || session.date <= today),
    [allSessions, today],
  );

  async function handleResetPassword() {
    setIsResetting(true);
    setResetError(null);
    setNewPassword(null);
    try {
      const result = await api.resetPassword(id);
      setNewPassword(result.initial_password);
    } catch (error) {
      setResetError(error instanceof Error ? error.message : 'Не удалось сбросить пароль');
    } finally {
      setIsResetting(false);
    }
  }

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
                ? `Программа: ${patient.program.title}, назначена ${formatRuDate(patient.program.assigned_at)} · Статус: ${patient.program_status ?? '—'} · Выполнение: ${formatPercent(patient.program_completion)}`
                : 'Программа ещё не назначена'}
            </p>
          </div>
          <div className="pilot-card-actions">
            <button
              className="btn"
              type="button"
              onClick={handleResetPassword}
              disabled={isResetting}
            >
              {isResetting ? 'Сброс…' : 'Сбросить пароль'}
            </button>
            <Link className="btn btn-primary" to={`/patients/${patient.id}/program`}>
              {patient.program ? 'Переназначить программу' : 'Назначить программу'}
            </Link>
          </div>
        </div>
      </div>

      {resetError && <ErrorBox message={resetError} />}
      {newPassword && (
        <div className="pilot-reset-result" role="status">
          <span>Новый пароль: <strong>{newPassword}</strong></span>
          <button className="btn" type="button" onClick={() => setNewPassword(null)}>
            Скрыть
          </button>
        </div>
      )}

      <div className="card">
        <div className="pilot-card-head">
          <div>
            <h2>График выполнения</h2>
            <p className="card-note">Время комплексов или давление и пульс по датам.</p>
          </div>
        </div>
        {sessionsQuery.loading ? (
          <Loading />
        ) : (
          <PilotHistoryChart
            sessions={allSessions}
            metric={metric}
            onMetricChange={setMetric}
            selectedSlots={selectedSlots}
            onSelectedSlotsChange={setSelectedSlots}
          />
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>История выполнения</h2>
        {sessionsQuery.loading && <Loading />}
        {sessionsQuery.error && <ErrorBox message={sessionsQuery.error} />}
        {!sessionsQuery.loading && !sessionsQuery.error && historySessions.length === 0 && (
          <div className="empty-state">
            <div className="empty-title">Нет данных о выполнении</div>
            <div className="empty-hint">Здесь появятся выполненные комплексы, включая будущие даты при разрешенной настройке.</div>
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
