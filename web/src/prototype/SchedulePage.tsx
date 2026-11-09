import { Link } from 'react-router-dom';
import { PATIENT } from './types';
import { usePrototype } from './store';

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function fmt(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

export function SchedulePage() {
  const { state, sessionsTotal } = usePrototype();
  const { weeks, startDate } = state.program;
  const rows = Array.from({ length: sessionsTotal }).map((_, i) => {
    const week = Math.floor(i / 3);
    const offset = [0, 2, 4][i % 3];
    const date = addDays(startDate, week * 7 + offset);
    const status = i < state.completed ? 'done' : i === state.completed ? 'missed' : 'future';
    return { i, week, date, status };
  });
  const done = rows.filter((r) => r.status === 'done').length;
  const missed = rows.filter((r) => r.status === 'missed').length;
  const future = rows.filter((r) => r.status === 'future').length;

  return (
    <section>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">Расписание</h1>
          <p className="proto-sub">Кто занимается на этой неделе и у кого пропуски.</p>
        </div>
        <button type="button" className="proto-btn ghost">Экспорт недели</button>
      </div>

      <div className="proto-tabs">
        <span className="proto-tab">Сегодня</span>
        <span className="proto-tab active">Неделя</span>
        <span className="proto-tab">Всё</span>
      </div>

      <div className="proto-stats">
        <div className="proto-stat"><div className="proto-stat-label">Занятий</div><div className="proto-stat-value">{sessionsTotal}</div><div className="proto-stat-sub">в программе</div></div>
        <div className="proto-stat"><div className="proto-stat-label">Выполнено</div><div className="proto-stat-value">{done}</div><div className="proto-stat-sub">по факту</div></div>
        <div className="proto-stat"><div className="proto-stat-label">Пропуски</div><div className="proto-stat-value">{missed}</div><div className="proto-stat-sub">причина указана</div></div>
        <div className="proto-stat"><div className="proto-stat-label">Впереди</div><div className="proto-stat-value">{future}</div><div className="proto-stat-sub">до конца программы</div></div>
      </div>

      <div className="proto-card" style={{ overflowX: 'auto' }}>
        <div style={{ display: 'flex', gap: 10, minWidth: weeks * 150 }}>
          {Array.from({ length: weeks }).map((_, w) => (
            <div key={w} style={{ flex: '0 0 140px' }}>
              <div className="proto-meta" style={{ fontWeight: 700, marginBottom: 5 }}>Неделя {w + 1}</div>
              {rows.filter((r) => r.week === w).map((r) => (
                <Link
                  key={r.i}
                  to={`/prototype/patients/${PATIENT.id}`}
                  style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
                >
                  <div className="proto-card" style={{ padding: 9, marginBottom: 7, borderLeft: `3px solid ${r.status === 'done' ? '#8fc9a3' : r.status === 'missed' ? '#d9a441' : '#b9dcd6'}` }}>
                    <div className="proto-meta" style={{ fontWeight: 700, color: 'var(--accent-dark)' }}>{fmt(r.date)} · 18:00</div>
                    <div className="proto-name" style={{ fontSize: 11.5, marginTop: 2 }}>{PATIENT.name.split(' ').slice(0, 2).join(' ')}</div>
                    <div className="proto-meta">12 упражнений</div>
                    <span className={`proto-chip ${r.status === 'done' ? 'good' : r.status === 'missed' ? 'warn' : ''}`} style={{ marginTop: 4 }}>
                      {r.status === 'done' ? 'выполнено' : r.status === 'missed' ? 'пропуск' : 'впереди'}
                    </span>
                    {r.status === 'missed' && <div className="proto-meta">причина: не было времени</div>}
                  </div>
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="proto-note">Названия упражнений в расписании не показываются: только количество и статус. Архив отложен.</p>
    </section>
  );
}
