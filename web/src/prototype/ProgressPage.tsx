import { Link } from 'react-router-dom';
import { PATIENT } from './types';
import { usePrototype } from './store';

const TECH = [80, 74, 77, 100, 100, 90, 100, 100, 83, 100, 100, 100];

export function ProgressPage() {
  const { state, sessionsTotal } = usePrototype();
  const completion = Math.round((state.completed / sessionsTotal) * 100);
  const after = state.after;

  return (
    <section>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">Мой прогресс</h1>
          <p className="proto-sub">{PATIENT.name} · Реабилитационная программа · неделя 4 из 6</p>
        </div>
        <Link className="proto-btn primary" to="/prototype/patient/before">Продолжить занятие</Link>
      </div>

      <div className="proto-hero">
        <div>
          <h2>{state.completed} из {sessionsTotal} занятий</h2>
          <p>Вы занимаетесь четвёртую неделю. Один пропуск — это нормально, главное — продолжать.</p>
        </div>
        <div className="proto-big">{completion}%<small>программы пройдено</small></div>
      </div>

      <div className="proto-stats">
        <div className="proto-stat"><div className="proto-stat-label">Занятия</div><div className="proto-stat-value">{state.completed} <small>из {sessionsTotal}</small></div><div className="proto-stat-sub">1 пропуск · впереди {Math.max(0, sessionsTotal - state.completed - 1)}</div></div>
        <div className="proto-stat"><div className="proto-stat-label">Техника</div><div className="proto-stat-value">77%</div><div className="proto-stat-sub">среднее по упражнениям</div></div>
        <div className="proto-stat"><div className="proto-stat-label">Давление</div><div className="proto-stat-value">{after ? `${after.systolic}/${after.diastolic}` : '128/82'} <small>мм рт. ст.</small></div><div className="proto-stat-sub">среднее за неделю</div></div>
        <div className="proto-stat"><div className="proto-stat-label">Пульс</div><div className="proto-stat-value">{after?.pulse ?? '76'} <small>уд/мин</small></div><div className="proto-stat-sub">среднее · браслет</div></div>
      </div>

      <div className="proto-grid overview">
        <div className="proto-left">
          <div className="proto-two">
            <div className="proto-card">
              <div className="proto-card-title">Занятия по неделям</div>
              <div className="proto-meta">план и факт · последние 4 недели</div>
              <svg className="proto-chart" viewBox="0 0 420 150" role="img" aria-label="Занятия по неделям">
                <g className="proto-gridline"><line x1="38" y1="130" x2="406" y2="130" /><line x1="38" y1="100" x2="406" y2="100" /><line x1="38" y1="70" x2="406" y2="70" /><line x1="38" y1="40" x2="406" y2="40" /><line x1="38" y1="10" x2="406" y2="10" /></g>
                <g className="proto-axis"><text x="8" y="133">0</text><text x="8" y="103">1</text><text x="8" y="73">2</text><text x="8" y="43">3</text><text x="8" y="13">4</text></g>
                <g fill="#dfe9eb"><rect x="66" y="40" width="18" height="90" rx="2" /><rect x="148" y="40" width="18" height="90" rx="2" /><rect x="230" y="40" width="18" height="90" rx="2" /><rect x="312" y="10" width="18" height="120" rx="2" /></g>
                <g fill="#0f766e"><rect x="88" y="40" width="18" height="90" rx="2" /><rect x="170" y="40" width="18" height="90" rx="2" /><rect x="252" y="40" width="18" height="90" rx="2" /><rect x="334" y="40" width="18" height="90" rx="2" /></g>
                <g className="proto-axis"><text x="66" y="145">1 нед</text><text x="148" y="145">2 нед</text><text x="230" y="145">3 нед</text><text x="312" y="145">4 нед</text></g>
              </svg>
            </div>
            <div className="proto-card">
              <div className="proto-card-title">Техника</div>
              <div className="proto-meta">среднее по упражнениям · последние 4 недели</div>
              <svg className="proto-chart" viewBox="0 0 300 150" role="img" aria-label="Техника по неделям">
                <g className="proto-gridline"><line x1="34" y1="130" x2="286" y2="130" /><line x1="34" y1="100" x2="286" y2="100" /><line x1="34" y1="70" x2="286" y2="70" /><line x1="34" y1="40" x2="286" y2="40" /><line x1="34" y1="10" x2="286" y2="10" /></g>
                <g className="proto-axis"><text x="4" y="133">60</text><text x="4" y="103">70</text><text x="4" y="73">80</text><text x="4" y="43">90</text><text x="4" y="13">100</text></g>
                <polyline fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points="56,112 118,101 180,91 260,94" />
                <g fill="#0f766e"><circle cx="56" cy="112" r="3" /><circle cx="118" cy="101" r="3" /><circle cx="180" cy="91" r="3" /><circle cx="260" cy="94" r="3" /></g>
                <g className="proto-axis"><text x="44" y="145">1 нед</text><text x="106" y="145">2 нед</text><text x="168" y="145">3 нед</text><text x="244" y="145">4 нед</text></g>
              </svg>
            </div>
          </div>

          <div className="proto-card">
            <div className="proto-card-title">По упражнениям</div>
            <div className="proto-meta">техника за всё время · без углов и медицинских терминов</div>
            <div className="proto-ex-list" style={{ marginTop: 6 }}>
              {TECH.map((value, i) => (
                <div className="proto-ex-row" key={i}>
                  <b>Упражнение {i + 1}</b>
                  <span className="tech">{value}%</span>
                  <span className={`tr ${value < 75 ? 'warn' : ''}`}>{value < 75 ? '−2' : value > 80 ? '+3' : '—'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="proto-right">
          <div className="proto-card">
            <div className="proto-card-title">Последнее занятие</div>
            <div className="proto-attention"><span>Дата</span><b style={{ marginLeft: 'auto' }}>07.11.2026</b></div>
            <div className="proto-attention"><span>Упражнения</span><b style={{ marginLeft: 'auto' }}>12 из 12</b></div>
            <div className="proto-attention"><span>Повторы</span><b style={{ marginLeft: 'auto' }}>120</b></div>
            <div className="proto-attention"><span>Техника</span><b style={{ marginLeft: 'auto' }}>79%</b></div>
            <div className="proto-attention"><span>Давление</span><b style={{ marginLeft: 'auto' }}>{after ? `${after.systolic}/${after.diastolic}` : '128/82'}</b></div>
            <div className="proto-attention"><span>Пульс</span><b style={{ marginLeft: 'auto' }}>{after?.pulse ?? '76'}</b></div>
            <div className="proto-attention"><span>Боль после</span><b style={{ marginLeft: 'auto' }}>{after?.pain ?? '2'}/10</b></div>
          </div>
          <div className="proto-card">
            <div className="proto-card-title">Что это значит</div>
            <div className="proto-note">Давление и пульс стабильны. Техника растёт — движения становятся точнее. Пропуск не обнуляет прогресс.</div>
            <div className="proto-note">Если почувствуете головокружение или слабость — остановитесь и свяжитесь с врачом.</div>
          </div>
          <Link className="proto-btn ghost" to="/prototype/patient">← Мои тренировки</Link>
        </div>
      </div>
    </section>
  );
}
