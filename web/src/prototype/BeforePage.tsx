import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Measurement } from './types';
import { usePrototype } from './store';

const EMPTY: Measurement = { systolic: '126', diastolic: '80', pulse: '74', pain: '1', wellbeing: '', comment: '', voice: false };

export function BeforePage() {
  const { state, saveBefore } = usePrototype();
  const navigate = useNavigate();
  const [m, setM] = useState<Measurement>(state.before ?? EMPTY);

  function set<K extends keyof Measurement>(key: K, value: Measurement[K]) {
    setM((prev) => ({ ...prev, [key]: value }));
  }

  function next(skip = false) {
    if (!skip) saveBefore(m);
    navigate('/prototype/patient/run');
  }

  return (
    <section>
      <Link className="proto-back" to="/prototype/patient">← Мои тренировки</Link>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">Замер до занятия</h1>
          <p className="proto-sub">Реабилитационная программа · сегодня, 18:00 · 12 упражнений</p>
        </div>
        <span className="proto-chip good">шаг 1 из 2</span>
      </div>

      <div className="proto-hero">
        <div>
          <h2>Для повышения информативности</h2>
          <p>Введите показатели или напишите комментарий. Это поможет врачу увидеть, как вы переносите нагрузку. Замер доступен только сейчас.</p>
        </div>
      </div>

      <div className="proto-grid overview">
        <div className="proto-left">
          <div className="proto-card">
            <div className="proto-card-title">Показатели</div>
            <div className="proto-row2">
              <label className="proto-field"><span>Давление, верхнее</span><input type="number" value={m.systolic} onChange={(e) => set('systolic', e.target.value)} /></label>
              <label className="proto-field"><span>Давление, нижнее</span><input type="number" value={m.diastolic} onChange={(e) => set('diastolic', e.target.value)} /></label>
            </div>
            <label className="proto-field"><span>Пульс</span><input type="number" value={m.pulse} onChange={(e) => set('pulse', e.target.value)} /><span className="proto-note">Пульс подставлен с браслета автоматически.</span></label>
            <label className="proto-field"><span>Боль, 0–10</span><input type="range" min={0} max={10} value={m.pain} onChange={(e) => set('pain', e.target.value)} /><span className="proto-note">Боль: {m.pain}/10</span></label>
            <label className="proto-field"><span>Самочувствие</span><textarea value={m.wellbeing} onChange={(e) => set('wellbeing', e.target.value)} placeholder="Опишите словами: что чувствуете, есть ли боль или усталость" /></label>
            <div className="proto-actions" style={{ marginTop: -2 }}>
              <button type="button" className={`proto-btn ${m.voice ? 'primary' : 'ghost'} small`} onClick={() => set('voice', !m.voice)}>🎙 {m.voice ? 'Голосовая заметка добавлена' : 'Записать голосом'}</button>
            </div>
            <label className="proto-field" style={{ marginTop: 10 }}><span>Комментарий</span><textarea value={m.comment} onChange={(e) => set('comment', e.target.value)} placeholder="Если не измеряли — напишите, почему" /></label>
          </div>
        </div>

        <div className="proto-right">
          <div className="proto-card">
            <div className="proto-card-title">До занятия</div>
            <div className="proto-note">Давление, пульс, боль и самочувствие — необязательные, но полезные данные. Они не блокируют занятие.</div>
            <div className="proto-actions">
              <button type="button" className="proto-btn primary" style={{ flex: 1 }} onClick={() => next(false)}>Сохранить замер</button>
            </div>
            <button type="button" className="proto-btn ghost small" style={{ width: '100%', marginTop: 6 }} onClick={() => next(true)}>Пропустить</button>
            <div className="proto-note">Если пропустите — вернуться к замеру будет нельзя.</div>
          </div>
          <div className="proto-card">
            <div className="proto-card-title">Данные</div>
            <div className="proto-note">Сохраняются в localStorage демо-версии и видны врачу после занятия.</div>
          </div>
        </div>
      </div>
    </section>
  );
}
