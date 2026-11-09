import { Link } from 'react-router-dom';
import { PATIENT } from './types';
import { usePrototype } from './store';

export function PatientHomePage() {
  const { state, sessionsTotal } = usePrototype();
  const completion = Math.round((state.completed / sessionsTotal) * 100);

  return (
    <section>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">Мои тренировки</h1>
          <p className="proto-sub">{PATIENT.name} · Реабилитационная программа · неделя 4 из 6</p>
        </div>
        <Link className="proto-btn ghost" to="/prototype/patient/progress">Мой прогресс</Link>
      </div>

      <div className="proto-hero">
        <div>
          <h2>{state.completed} из {sessionsTotal} занятий</h2>
          <p>Вы занимаетесь четвёртую неделю. Один пропуск — это нормально, главное — продолжать.</p>
        </div>
        <div className="proto-big">{completion}%<small>программы пройдено</small></div>
      </div>

      <div className="proto-grid overview">
        <div className="proto-left">
          <div className="proto-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div className="proto-card-title">Следующее занятие — сегодня, 18:00</div>
                <div className="proto-meta">12 упражнений · неделя 4 из 6 · 42 минуты</div>
              </div>
              <Link className="proto-btn primary" to="/prototype/patient/before">Начать занятие</Link>
            </div>
            <div className="proto-note">Перед занятием — необязательный замер. Главное — само занятие.</div>
          </div>

          <div className="proto-card">
            <div className="proto-card-title">Последнее занятие</div>
            <div className="proto-meta">07.11.2026 · 12 из 12 упражнений · 120 повторов · техника 79%</div>
            <div className="proto-attention"><span>Давление</span><b style={{ marginLeft: 'auto' }}>{state.after ? `${state.after.systolic}/${state.after.diastolic}` : '128/82'}</b></div>
            <div className="proto-attention"><span>Пульс</span><b style={{ marginLeft: 'auto' }}>{state.after?.pulse ?? '76'}</b></div>
            <div className="proto-attention"><span>Боль после</span><b style={{ marginLeft: 'auto' }}>{state.after?.pain ?? '2'}/10</b></div>
            <Link className="proto-btn ghost small" style={{ width: '100%', marginTop: 8 }} to="/prototype/patient/progress">Открыть занятие →</Link>
          </div>
        </div>

        <div className="proto-right">
          <div className="proto-card">
            <div className="proto-card-title">Что это значит</div>
            <div className="proto-note">Давление и пульс стабильны. Техника растёт — движения становятся точнее. Пропуск не обнуляет прогресс.</div>
            <div className="proto-note">Если почувствуете головокружение или слабость — остановитесь и свяжитесь с врачом.</div>
          </div>
          <div className="proto-card">
            <div className="proto-card-title">Быстрые ссылки</div>
            <Link className="proto-btn ghost small" style={{ width: '100%', marginBottom: 6 }} to="/prototype/patient/progress">Мой прогресс</Link>
            <Link className="proto-btn ghost small" style={{ width: '100%', marginBottom: 6 }} to="/prototype/patient/before">Замер до занятия</Link>
            <Link className="proto-btn ghost small" style={{ width: '100%' }} to="/prototype/patient/run">Занятие</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
