import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PATIENT, type Measurement } from './types';
import { usePrototype } from './store';

const EMPTY: Measurement = { systolic: '128', diastolic: '82', pulse: '76', pain: '2', wellbeing: '', comment: '', voice: false };

export function AfterPage() {
  const { state, saveAfter, completeSession } = usePrototype();
  const navigate = useNavigate();
  const [m, setM] = useState<Measurement>(state.after ?? EMPTY);
  const [feedback, setFeedback] = useState(state.feedback);
  const [voice, setVoice] = useState(state.feedbackVoice);

  function set<K extends keyof Measurement>(key: K, value: Measurement[K]) {
    setM((prev) => ({ ...prev, [key]: value }));
  }

  function finish() {
    saveAfter(m, feedback, voice);
    completeSession();
    navigate('/prototype/patient/progress');
  }

  return (
    <section>
      <Link className="proto-back" to="/prototype/patient">← Мои тренировки</Link>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">Замер после занятия</h1>
          <p className="proto-sub">{PATIENT.name} · Реабилитационная программа · 12 упражнений</p>
        </div>
        <span className="proto-chip good">шаг 2 из 2</span>
      </div>

      <div className="proto-grid overview" style={{ marginTop: 12 }}>
        <div className="proto-left">
          <div className="proto-card" style={{ background: '#fbfdfd' }}>
            <div className="proto-card-title">До занятия</div>
            <div className="proto-attention"><span>Давление</span><b style={{ marginLeft: 'auto' }}>{state.before ? `${state.before.systolic}/${state.before.diastolic}` : '126/80'}</b></div>
            <div className="proto-attention"><span>Пульс</span><b style={{ marginLeft: 'auto' }}>{state.before?.pulse ?? '74'}</b></div>
            <div className="proto-attention"><span>Боль</span><b style={{ marginLeft: 'auto' }}>{state.before?.pain ?? '1'}/10</b></div>
          </div>

          <div className="proto-card">
            <div className="proto-card-title">Показатели после</div>
            <div className="proto-row2">
              <label className="proto-field"><span>Давление, верхнее</span><input type="number" value={m.systolic} onChange={(e) => set('systolic', e.target.value)} /></label>
              <label className="proto-field"><span>Давление, нижнее</span><input type="number" value={m.diastolic} onChange={(e) => set('diastolic', e.target.value)} /></label>
            </div>
            <label className="proto-field"><span>Пульс</span><input type="number" value={m.pulse} onChange={(e) => set('pulse', e.target.value)} /></label>
            <label className="proto-field"><span>Боль, 0–10</span><input type="range" min={0} max={10} value={m.pain} onChange={(e) => set('pain', e.target.value)} /><span className="proto-note">Боль: {m.pain}/10</span></label>
            <label className="proto-field"><span>Самочувствие</span><textarea value={m.wellbeing} onChange={(e) => set('wellbeing', e.target.value)} placeholder="Опишите словами: что чувствуете после нагрузки" /></label>
            <div className="proto-actions" style={{ marginTop: -2 }}>
              <button type="button" className={`proto-btn ${m.voice ? 'primary' : 'ghost'} small`} onClick={() => set('voice', !m.voice)}>🎙 {m.voice ? 'Голосовая заметка добавлена' : 'Записать голосом'}</button>
            </div>
            <label className="proto-field" style={{ marginTop: 10 }}><span>Комментарий</span><textarea value={m.comment} onChange={(e) => set('comment', e.target.value)} placeholder="Например: измерил сразу после последнего подхода" /></label>
          </div>

          <div className="proto-card">
            <div className="proto-card-title">Отзыв о занятии</div>
            <div className="proto-note">Что было легко, а что тяжело? Можно написать словами или записать голосом.</div>
            <label className="proto-field"><textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Например: упражнения дались легче, к концу появилась усталость." /></label>
            <button type="button" className={`proto-btn ${voice ? 'primary' : 'ghost'} small`} onClick={() => setVoice((v) => !v)}>🎙 {voice ? 'Голосовой отзыв добавлен' : 'Записать отзыв'}</button>
          </div>
        </div>

        <div className="proto-right">
          <div className="proto-card">
            <div className="proto-card-title">Завершение</div>
            <div className="proto-note">После сохранения данные увидит врач. Замер после занятия доступен только сейчас.</div>
            <button type="button" className="proto-btn primary" style={{ width: '100%', marginTop: 8 }} onClick={finish}>Сохранить замер</button>
            <button type="button" className="proto-btn ghost small" style={{ width: '100%', marginTop: 6 }} onClick={finish}>Завершить без отзыва</button>
          </div>
          <div className="proto-card">
            <div className="proto-card-title">Что дальше</div>
            <div className="proto-note">После сохранения — «Мой прогресс»: занятия, техника, давление и пульс.</div>
          </div>
        </div>
      </div>
    </section>
  );
}
