import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PATIENT, type Exercise } from './types';
import { usePrototype } from './store';

export function SessionEditorPage() {
  const { state, saveExercises } = usePrototype();
  const [rows, setRows] = useState<Exercise[]>(() => state.program.exercises.map((e) => ({ ...e })));
  const [saved, setSaved] = useState(false);

  const sets = rows.reduce((a, e) => a + e.sets, 0);
  const reps = rows.reduce((a, e) => a + e.sets * e.reps, 0);

  function patch(id: number, patch: Partial<Exercise>) {
    setRows((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    setSaved(false);
  }

  function save() {
    saveExercises(rows);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  }

  return (
    <section>
      <Link className="proto-back" to={`/prototype/patients/${PATIENT.id}/program`}>← Назначение программы</Link>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">Редактор занятия</h1>
          <p className="proto-sub">{PATIENT.name} · 09.11.2026 · занятие 1 из 18</p>
          <div className="proto-program"><b>Реабилитационная программа</b> · неделя 1 из 6</div>
        </div>
        <div className="proto-actions" style={{ marginTop: 0 }}>
          <button type="button" className="proto-btn ghost" onClick={() => setRows(state.program.exercises.map((e) => ({ ...e })))}>Применить типовую</button>
          <button type="button" className="proto-btn primary" onClick={save}>Сохранить занятие</button>
        </div>
      </div>

      <div className="proto-tabs">
        <Link className="proto-tab" to={`/prototype/patients/${PATIENT.id}`}>Обзор</Link>
        <Link className="proto-tab" to={`/prototype/patients/${PATIENT.id}/program`}>Программа</Link>
        <span className="proto-tab active">Занятие</span>
        <Link className="proto-tab" to="/prototype/schedule">Расписание</Link>
      </div>

      {saved && <div className="proto-success">Занятие сохранено в localStorage.</div>}

      <div className="proto-grid overview" style={{ marginTop: 12 }}>
        <div className="proto-left">
          <div className="proto-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '13px 14px 9px' }}>
              <div className="proto-card-title">Упражнения занятия</div>
              <div className="proto-meta">12 упражнений · порядок и параметры можно менять</div>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="proto-table" style={{ minWidth: 680 }}>
                <thead>
                  <tr><th>№</th><th>Упражнение</th><th>Подходы</th><th>Повторы</th><th>Метрика 1</th><th>Метрика 2</th><th>Сторона</th></tr>
                </thead>
                <tbody>
                  {rows.map((e) => (
                    <tr key={e.id} style={{ cursor: 'default' }}>
                      <td>{e.id}</td>
                      <td className="proto-name">{e.title}</td>
                      <td><input className="proto-input" style={{ width: 54 }} type="number" min={1} value={e.sets} onChange={(ev) => patch(e.id, { sets: Number(ev.target.value) || 1 })} /></td>
                      <td><input className="proto-input" style={{ width: 54 }} type="number" min={1} value={e.reps} onChange={(ev) => patch(e.id, { reps: Number(ev.target.value) || 1 })} /></td>
                      <td><input className="proto-input" style={{ width: 66 }} value={e.metric1} onChange={(ev) => patch(e.id, { metric1: ev.target.value })} /></td>
                      <td><input className="proto-input" style={{ width: 66 }} value={e.metric2} onChange={(ev) => patch(e.id, { metric2: ev.target.value })} /></td>
                      <td>
                        <select className="proto-input" value={e.side} onChange={(ev) => patch(e.id, { side: ev.target.value as Exercise['side'] })}>
                          <option>обе</option><option>правая</option><option>левая</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ padding: '0 14px 12px' }}>
              <button type="button" className="proto-btn ghost small" style={{ width: '100%', marginTop: 8 }} onClick={() => {
                const id = rows.length + 1;
                setRows((prev) => [...prev, { id, title: `Упражнение ${id}`, sets: 2, reps: 10, metric1: '0–45', metric2: '0–30', side: 'обе' }]);
              }}>+ Добавить упражнение</button>
            </div>
          </div>
        </div>

        <div className="proto-right">
          <div className="proto-card">
            <div className="proto-card-title">Итог занятия</div>
            <div className="proto-attention"><span>Упражнений</span><b style={{ marginLeft: 'auto' }}>{rows.length}</b></div>
            <div className="proto-attention"><span>Подходов</span><b style={{ marginLeft: 'auto' }}>{sets}</b></div>
            <div className="proto-attention"><span>Повторов</span><b style={{ marginLeft: 'auto' }}>{reps}</b></div>
            <div className="proto-attention"><span>Длительность</span><b style={{ marginLeft: 'auto' }}>~{Math.max(20, Math.round(reps / 8))} мин</b></div>
          </div>
          <div className="proto-card">
            <div className="proto-card-title">Параметры</div>
            <div className="proto-note">Для каждого упражнения: подходы, повторы, диапазоны метрик 1–2, сторона. Значения по умолчанию взяты из конфига упражнения.</div>
            <div className="proto-note">В прототипе значения метрик — текстовые заглушки; проверка «мин &lt; макс» появится в рабочей версии.</div>
          </div>
          <div className="proto-card">
            <div className="proto-card-title">Типовая программа</div>
            <div className="proto-note">Шаблон содержит 12 упражнений. «Применить типовую» вернёт исходный состав; даты программы не меняются.</div>
          </div>
        </div>
      </div>

      <div className="proto-actions" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
        <Link className="proto-btn ghost" to={`/prototype/patients/${PATIENT.id}/program`}>Отмена</Link>
        <button type="button" className="proto-btn primary" onClick={save}>Сохранить занятие</button>
      </div>
    </section>
  );
}
