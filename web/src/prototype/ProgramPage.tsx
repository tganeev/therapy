import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PATIENT } from './types';
import { usePrototype } from './store';
import { programFromPatient, useLivePatient } from './live';

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function fmt(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
}

export function ProgramPage() {
  const { state, saveProgram } = usePrototype();
  const { id = '' } = useParams();
  const livePatient = useLivePatient(id);
  const navigate = useNavigate();
  const [weeks, setWeeks] = useState(state.program.weeks);
  const [startDate, setStartDate] = useState(state.program.startDate);
  const [saved, setSaved] = useState(false);
  const total = weeks * 3;

  const dates: string[] = [];
  for (let w = 0; w < weeks; w += 1) {
    for (const offset of [0, 2, 4]) dates.push(addDays(startDate, w * 7 + offset));
  }

  function save() {
    saveProgram({ ...state.program, weeks, startDate });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  }


  if (livePatient.live) {
    if (livePatient.loading) return <div className="proto-card">Загружаем программу из API…</div>;
    if (livePatient.error) return <div className="proto-card">Ошибка API: {livePatient.error}</div>;
    const detail = livePatient.data ? programFromPatient(livePatient.data.patient) : null;
    if (!detail) return <div className="proto-card">Программа не назначена. <Link to={`/prototype/patients/${id}`}>← К пациенту</Link></div>;
    const a = detail.assignment;
    return (
      <section>
        <Link className="proto-back" to={`/prototype/patients/${id}`}>← К пациенту</Link>
        <div className="proto-head">
          <div>
            <h1 className="proto-h1">Назначение программы</h1>
            <p className="proto-sub">Live API · программа с сервера</p>
            <div className="proto-program"><b>{a.title}</b> · {a.period_weeks} недель · старт {a.starts_on}</div>
          </div>
          <span className="proto-chip good">live API</span>
        </div>
        <div className="proto-tabs">
          <Link className="proto-tab" to={`/prototype/patients/${id}`}>Обзор</Link>
          <span className="proto-tab active">Программа</span>
          <Link className="proto-tab" to="/prototype/schedule">Расписание</Link>
        </div>
        <div className="proto-grid overview" style={{ marginTop: 12 }}>
          <div className="proto-left">
            <div className="proto-card">
              <div className="proto-card-title">План занятий</div>
              <div className="proto-meta">{detail.planned_sessions.length} занятий · {detail.templates.length} шаблонов</div>
              <div className="proto-note">Даты и состав — с сервера. Редактор 12 упражнений в этом режиме отключён: backend хранит другой формат.</div>
              <div className="proto-ex-list" style={{ marginTop: 8 }}>
                {detail.planned_sessions.slice(0, 10).map((ps) => (
                  <div className="proto-ex-row" key={ps.id}>
                    <b>{ps.date} · {ps.time_of_day.slice(0, 5)}</b>
                    <span className="tech">{ps.exercises.length} упр.</span>
                    <span className="tr">#{ps.seq_no}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="proto-right">
            <div className="proto-card">
              <div className="proto-card-title">Параметры</div>
              <div className="proto-attention"><span>Период</span><b style={{ marginLeft: 'auto' }}>{a.period_weeks} недель</b></div>
              <div className="proto-attention"><span>Старт</span><b style={{ marginLeft: 'auto' }}>{a.starts_on}</b></div>
              <div className="proto-attention"><span>Занятий</span><b style={{ marginLeft: 'auto' }}>{detail.planned_sessions.length}</b></div>
              <div className="proto-attention"><span>Упражнений в шаблоне</span><b style={{ marginLeft: 'auto' }}>{detail.templates[0]?.exercises.length ?? '—'}</b></div>
            </div>
            <div className="proto-card">
              <div className="proto-card-title">Что дальше</div>
              <div className="proto-note">C1: программа и план — live. Замеры, отзывы и 12 упражнений — локальный слой до миграций backend.</div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section>
      <Link className="proto-back" to={`/prototype/patients/${PATIENT.id}`}>← К пациенту</Link>
      <div className="proto-head">
        <div>
          <h1 className="proto-h1">Назначение программы</h1>
          <p className="proto-sub">{PATIENT.name} · {PATIENT.age} лет · МКБ-10 {PATIENT.icd}</p>
          <div className="proto-program"><b>Реабилитационная программа</b> · {weeks} недель · {total} занятий</div>
        </div>
        <div className="proto-actions" style={{ marginTop: 0 }}>
          <button type="button" className="proto-btn ghost" onClick={() => { setWeeks(6); setStartDate('2026-11-09'); }}>Типовая программа</button>
        </div>
      </div>

      <div className="proto-tabs">
        <Link className="proto-tab" to={`/prototype/patients/${PATIENT.id}`}>Обзор</Link>
        <span className="proto-tab active">Программа</span>
        <Link className="proto-tab" to="/prototype/schedule">Расписание</Link>
        <Link className="proto-tab" to="/prototype/patient/progress">Выполнение</Link>
      </div>

      {saved && <div className="proto-success">Программа сохранена в localStorage.</div>}

      <div className="proto-grid overview" style={{ marginTop: 12 }}>
        <div className="proto-left">
          <div className="proto-card">
            <div className="proto-card-title">Параметры</div>
            <div className="proto-form-grid">
              <label className="proto-field"><span>Название программы</span><input value="Реабилитационная программа" readOnly /></label>
              <label className="proto-field"><span>Длительность, недель</span><input type="number" min={1} max={52} value={weeks} onChange={(e) => setWeeks(Math.max(1, Math.min(52, Number(e.target.value) || 1)))} /></label>
              <label className="proto-field"><span>Дата старта</span><input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
              <label className="proto-field"><span>Окончание</span><input value={addDays(startDate, weeks * 7 - 1)} readOnly /></label>
            </div>
            <div className="proto-note">4 недели — не обязательный стандарт. Срок и фазы задаёт врач.</div>
          </div>

          <div className="proto-card">
            <div className="proto-card-title">Календарь назначений</div>
            <div className="proto-meta">3 занятия в неделю · {weeks} недель · {dates.length} занятий</div>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(weeks, 6)}, 1fr)`, gap: 8, marginTop: 10 }}>
              {Array.from({ length: weeks }).map((_, w) => (
                <div key={w} style={{ borderRight: w < weeks - 1 ? '1px solid #edf2f3' : 0, paddingRight: 8 }}>
                  <div className="proto-meta" style={{ fontWeight: 600 }}>Неделя {w + 1}</div>
                  {[0, 1, 2].map((i) => {
                    const date = dates[w * 3 + i];
                    return <div key={date} className="proto-cal-day has" style={{ marginTop: 4 }}>{fmt(date)} · занятие</div>;
                  })}
                </div>
              ))}
            </div>
            <div className="proto-note">Даты можно переставлять; состав занятия — отдельно. В календаре нет названий упражнений.</div>
          </div>
        </div>

        <div className="proto-right">
          <div className="proto-card">
            <div className="proto-card-title">Занятие</div>
            <div className="proto-attention"><span>Упражнений</span><b style={{ marginLeft: 'auto' }}>12</b></div>
            <div className="proto-attention"><span>Подходов</span><b style={{ marginLeft: 'auto' }}>31</b></div>
            <div className="proto-attention"><span>Повторов</span><b style={{ marginLeft: 'auto' }}>316</b></div>
            <div className="proto-attention"><span>Метрики</span><b style={{ marginLeft: 'auto' }}>1–2</b></div>
            <button type="button" className="proto-btn primary" style={{ width: '100%', marginTop: 8 }} onClick={() => navigate(`/prototype/patients/${PATIENT.id}/program/session`)}>Редактировать занятие →</button>
            <div className="proto-note">Состав упражнений — в редакторе занятия.</div>
          </div>

          <div className="proto-card">
            <div className="proto-card-title">Копирование</div>
            <button type="button" className="proto-btn ghost small" style={{ width: '100%', marginBottom: 6 }}>Копировать день</button>
            <button type="button" className="proto-btn ghost small" style={{ width: '100%', marginBottom: 6 }}>Копировать неделю</button>
            <button type="button" className="proto-btn ghost small" style={{ width: '100%' }}>Сдвинуть все даты</button>
            <div className="proto-note">В прототипе кнопки показывают место для логики; даты меняются через поля выше.</div>
          </div>

          <div className="proto-card">
            <div className="proto-card-title">Пациент увидит</div>
            <div className="proto-note"><b>{dates.length} занятий</b> · {weeks} недель · 3 в неделю<br />В каждом занятии — 12 упражнений.</div>
          </div>
        </div>
      </div>

      <div className="proto-actions" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
        <Link className="proto-btn ghost" to={`/prototype/patients/${PATIENT.id}`}>Отмена</Link>
        <button type="button" className="proto-btn primary" onClick={save}>Сохранить программу</button>
      </div>
    </section>
  );
}
