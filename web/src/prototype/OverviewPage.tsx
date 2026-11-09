import { Link, useNavigate } from 'react-router-dom';
import { PATIENT } from './types';
import { usePrototype } from './store';

export function OverviewPage() {
  const { state, sessionsTotal } = usePrototype();
  const navigate = useNavigate();
  const completion = Math.round((state.completed / sessionsTotal) * 100);
  const after = state.after;

  return (
    <section>
      <Link className="proto-back" to="/prototype/patients">← Пациенты</Link>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">{PATIENT.name}</h1>
          <p className="proto-sub">{PATIENT.age} лет · МКБ-10 {PATIENT.icd} · <span className="proto-chip good">активна</span></p>
          <div className="proto-program"><b>Реабилитационная программа</b> · неделя 4 из 6 · 12 упражнений</div>
        </div>
        <div className="proto-actions" style={{ marginTop: 0 }}>
          <Link className="proto-btn ghost" to={`/prototype/patients/${PATIENT.id}/program`}>Изменить программу</Link>
          <button type="button" className="proto-btn primary" onClick={() => navigate('/prototype/patient')}>Кабинет пациента</button>
        </div>
      </div>

      <div className="proto-tabs">
        <span className="proto-tab active">Обзор</span>
        <Link className="proto-tab" to={`/prototype/patients/${PATIENT.id}/program`}>Программа</Link>
        <Link className="proto-tab" to="/prototype/schedule">Расписание</Link>
        <Link className="proto-tab" to="/prototype/patient/progress">Выполнение</Link>
        <Link className="proto-tab" to="/prototype/patient/progress">Состояние</Link>
        <span className="proto-tab">Техника</span>
      </div>

      <div className="proto-grid overview">
        <div className="proto-left">
          <div className="proto-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div>
                <div className="proto-card-title">Сегодня, 18:00 · занятие {Math.min(state.completed + 1, sessionsTotal)} из {sessionsTotal}</div>
                <div className="proto-meta">12 упражнений · неделя 4 из 6 · данные увидит врач после занятия</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                  <div className="proto-bar" style={{ width: 160 }}><i style={{ width: `${completion}%` }} /></div>
                  <span style={{ fontSize: 11.5, fontWeight: 600 }}>{state.completed} из {sessionsTotal}</span>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                <span className="proto-chip good">следующее занятие</span>
                <button type="button" className="proto-btn primary" onClick={() => navigate('/prototype/patient/before')}>Открыть занятие</button>
              </div>
            </div>
          </div>

          <div className="proto-two">
            <div className="proto-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div><div className="proto-card-title">Последнее занятие</div><div className="proto-meta">07.11.2026, 18:40 · 42 минуты</div></div>
                <span className="proto-chip good">завершено</span>
              </div>
              <div style={{ marginTop: 6 }}>
                <div className="proto-attention"><span className="proto-dot good" /><span>Упражнения: <b>12 из 12</b></span></div>
                <div className="proto-attention"><span className="proto-dot" /><span>Повторы: <b>120</b> · техника <b>79%</b></span></div>
                <div className="proto-attention"><span className="proto-dot" /><span>Давление: <b>{after ? `${after.systolic}/${after.diastolic}` : '128/82'}</b> · пульс <b>{after?.pulse ?? '76'}</b></span></div>
                <div className="proto-attention"><span className="proto-dot" /><span>Отзыв: <b>текст + голос</b></span></div>
              </div>
              <button type="button" className="proto-btn ghost small" style={{ width: '100%', marginTop: 8 }} onClick={() => navigate('/prototype/patient/progress')}>Детали занятия →</button>
            </div>

            <div className="proto-card">
              <div className="proto-card-title">Динамика</div>
              <div className="proto-attention"><span>Посещаемость</span><b style={{ marginLeft: 'auto' }}>92%</b></div>
              <div className="proto-attention"><span>Техника</span><b style={{ marginLeft: 'auto' }}>77%</b></div>
              <div className="proto-attention"><span>Боль после</span><b style={{ marginLeft: 'auto' }}>{after?.pain ?? '2'}/10</b></div>
              <div className="proto-actions">
                <button type="button" className="proto-btn ghost small" onClick={() => navigate('/prototype/patient/progress')}>Техника →</button>
                <button type="button" className="proto-btn ghost small" onClick={() => navigate('/prototype/patient/progress')}>Состояние →</button>
              </div>
            </div>
          </div>
        </div>

        <div className="proto-right">
          <div className="proto-card">
            <div className="proto-card-title">Требует внимания</div>
            <div className="proto-attention"><span className="proto-dot" /><span><b>1 пропуск</b> за программу, причина указана.</span></div>
            <div className="proto-attention"><span className="proto-dot warn" /><span><b>Техника:</b> снижение по одному упражнению за 3 занятия.</span></div>
            <div className="proto-attention"><span className="proto-dot" /><span><b>Боль после:</b> 2/10, без роста.</span></div>
          </div>

          <div className="proto-card">
            <div className="proto-card-title">Комментарий врача</div>
            <div className="proto-quote" style={{ borderLeftColor: '#d9a441', marginTop: 6 }}>{state.doctorComment}</div>
            <div className="proto-meta" style={{ marginTop: 6 }}>Пациент видит комментарий в занятии и получает уведомление.</div>
            <button type="button" className="proto-btn ghost small" style={{ width: '100%', marginTop: 7 }}>Написать ещё</button>
          </div>
        </div>
      </div>
    </section>
  );
}
