import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PATIENT } from './types';
import { usePrototype } from './store';

export function RunPage() {
  const { state } = usePrototype();
  const navigate = useNavigate();
  const [seconds, setSeconds] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [paused]);

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <section>
      <Link className="proto-back" to="/prototype/patient">← Мои тренировки</Link>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">Занятие</h1>
          <p className="proto-sub">{PATIENT.name} · Реабилитационная программа · 12 упражнений</p>
        </div>
        <span className="proto-chip good">камера · демо</span>
      </div>

      <div className="proto-grid overview" style={{ marginTop: 12 }}>
        <div className="proto-left">
          <div className="proto-camera">
            <div className="proto-camera-label">Камера<br /><small>В рабочей версии здесь скелет и подсказки по технике</small></div>
          </div>
          <div className="proto-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div>
                <div className="proto-card-title">Упражнение 1 из 12</div>
                <div className="proto-meta">3 подхода · 10 повторов · метрика 1: 0–90</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 24, fontWeight: 700 }}>{mm}:{ss}</div>
                <div className="proto-meta">длительность</div>
              </div>
            </div>
            <div className="proto-progress" style={{ marginTop: 9 }}><i style={{ width: '35%' }} /></div>
            <div className="proto-actions">
              <button type="button" className="proto-btn ghost" onClick={() => setPaused((p) => !p)}>{paused ? 'Продолжить' : 'Пауза'}</button>
              <button type="button" className="proto-btn primary" onClick={() => navigate('/prototype/patient/after')}>Завершить занятие</button>
            </div>
          </div>
        </div>

        <div className="proto-right">
          <div className="proto-card">
            <div className="proto-card-title">Подсказка</div>
            <div className="proto-quote">Следите за дыханием. Если появилась боль — уменьшите диапазон движения.</div>
            <div className="proto-note">Подсказки в прототипе статические; в рабочей версии — по данным камеры.</div>
          </div>
          <div className="proto-card">
            <div className="proto-card-title">Состояние</div>
            <div className="proto-attention"><span>До занятия</span><b style={{ marginLeft: 'auto' }}>{state.before ? `${state.before.systolic}/${state.before.diastolic}` : '126/80'}</b></div>
            <div className="proto-attention"><span>Пульс</span><b style={{ marginLeft: 'auto' }}>{state.before?.pulse ?? '74'}</b></div>
            <div className="proto-attention"><span>Боль</span><b style={{ marginLeft: 'auto' }}>{state.before?.pain ?? '1'}/10</b></div>
          </div>
        </div>
      </div>
    </section>
  );
}
