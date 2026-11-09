import { useNavigate } from 'react-router-dom';
import { PATIENT } from './types';
import { usePrototype } from './store';
import { useLivePatients } from './live';

export function PatientsPage() {
  const navigate = useNavigate();
  const { state, sessionsTotal } = usePrototype();
  const live = useLivePatients();
  const completion = Math.round((state.completed / sessionsTotal) * 100);

  if (live.live) {
    if (live.loading) return <div className="proto-card">Загружаем пациентов из API…</div>;
    if (live.error) return <div className="proto-card">Ошибка API: {live.error}</div>;
    const rows = live.data ?? [];
    return (
      <section>
        <div className="proto-head">
          <div><h1 className="proto-h1">Пациенты</h1><p className="proto-sub">Live API · данные с сервера. Техника и состояние — в карточке.</p></div>
          <span className="proto-chip good">live</span>
        </div>
        <div className="proto-tabs"><span className="proto-tab active">Активные {rows.length}</span><span className="proto-tab">Архив</span></div>
        <div className="proto-card" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="proto-table">
            <thead><tr><th>Пациент</th><th>Программа</th><th>Выполнение</th><th>Последняя активность</th><th /></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.patient.id} onClick={() => navigate(`/prototype/patients/${row.patient.id}`)}>
                  <td><div className="proto-name">{row.patient.full_name}</div><div className="proto-meta">{row.patient.birth_year ? `${new Date().getFullYear() - row.patient.birth_year} лет` : 'возраст не указан'} · ID {row.patient.id.slice(0, 8)}</div></td>
                  <td><div className="proto-name">{row.patient.program?.title ?? '—'}</div><div className="proto-meta">{row.patient.program ? `${row.patient.program.period_weeks} недель · ${row.patient.program.exercises.length} упражнений` : 'программы нет'}</div></td>
                  <td><div style={{ display: 'flex', alignItems: 'center', gap: 7 }}><div className="proto-bar" style={{ width: 80 }}><i style={{ width: `${Math.round((row.program_completion ?? 0) * 100)}%` }} /></div><strong style={{ fontSize: 12 }}>{row.program_completion === null ? '—' : `${Math.round(row.program_completion * 100)}%`}</strong></div><div className="proto-meta">{row.totals.sessions} сессий · {row.totals.total_reps} повторов</div></td>
                  <td>{row.last_session ? <><div className="proto-name" style={{ fontSize: 12 }}>{new Date(row.last_session.started_at).toLocaleDateString('ru-RU')}</div><div className="proto-meta">{row.last_session.exercise_id} · {row.last_session.summary.total_reps} повторов</div></> : <div className="proto-meta">—</div>}</td>
                  <td className="proto-muted">⋯</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="proto-note">Live API: пациенты и агрегаты — с сервера. Редактор занятия, замеры и отзывы пока локальные.</p>
      </section>
    );
  }

  return (
    <section>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">Пациенты</h1>
          <p className="proto-sub">Активные и архив. Техника и состояние — в карточке пациента, не в списке.</p>
        </div>
        <button type="button" className="proto-btn primary">+ Новый пациент</button>
      </div>

      <div className="proto-tabs">
        <span className="proto-tab active">Активные 3</span>
        <span className="proto-tab">Архив 1</span>
      </div>

      <div className="proto-card" style={{ padding: 0, overflow: 'hidden' }}>
        <table className="proto-table">
          <thead>
            <tr>
              <th>Пациент</th>
              <th>Программа</th>
              <th>Выполнение</th>
              <th>Последняя активность</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr onClick={() => navigate(`/prototype/patients/${PATIENT.id}`)}>
              <td>
                <div className="proto-name">{PATIENT.name}</div>
                <div className="proto-meta">{PATIENT.age} лет · ID {PATIENT.id}</div>
                <span className="proto-chip warn">1 пропуск</span>
              </td>
              <td>
                <div className="proto-name">Реабилитационная программа</div>
                <div className="proto-meta">неделя 4 из 6 · следующее: сегодня, 18:00</div>
              </td>
              <td>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <div className="proto-bar" style={{ width: 80 }}><i style={{ width: `${completion}%` }} /></div>
                  <strong style={{ fontSize: 12 }}>{completion}%</strong>
                </div>
                <div className="proto-meta">{state.completed} из {sessionsTotal} занятий</div>
              </td>
              <td>
                <div className="proto-name" style={{ fontSize: 12 }}>07.11.2026</div>
                <div className="proto-meta">12 упражнений</div>
              </td>
              <td className="proto-muted">⋯</td>
            </tr>
            <tr onClick={() => navigate(`/prototype/patients/${PATIENT.id}`)}>
              <td><div className="proto-name">Петров Дмитрий Александрович</div><div className="proto-meta">41 год · ID petrov</div></td>
              <td><div className="proto-name">Реабилитационная программа</div><div className="proto-meta">неделя 2 из 6 · следующее: сегодня, 19:00</div></td>
              <td><div className="proto-name">75%</div><div className="proto-meta">6 из 8 занятий</div></td>
              <td><div className="proto-name" style={{ fontSize: 12 }}>2 дня назад</div><div className="proto-meta">12 упражнений</div></td>
              <td className="proto-muted">⋯</td>
            </tr>
            <tr onClick={() => navigate(`/prototype/patients/${PATIENT.id}`)}>
              <td><div className="proto-name">Козлов Игорь Валерьевич</div><div className="proto-meta">52 года · ID kozlov</div><span className="proto-chip">нет занятий</span></td>
              <td><div className="proto-name">Реабилитационная программа</div><div className="proto-meta">неделя 1 из 6 · старт сегодня</div></td>
              <td><div className="proto-meta">—</div></td>
              <td><div className="proto-meta">—</div></td>
              <td className="proto-muted">⋯</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="proto-note">Прототип: архив отложен, вкладка «Архив» пока неактивна. Данные — демонстрационные, сохраняются в localStorage.</p>
    </section>
  );
}
