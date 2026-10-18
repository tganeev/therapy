// Назначение программы: шаблоны занятий, генерация плана, история версий.

import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import type {
  ExerciseId,
  ProgramAssignInput,
  ProgramDetail,
  SessionTemplate,
  TemplateExercise,
} from '../api/types';
import { DaysOfWeekPicker, daysLabel } from '../components/DaysOfWeekPicker';
import { PageTabs } from '../components/PageTabs';
import { ErrorBox, Loading } from '../components/ui';
import { exerciseTitle } from '../lib/exercises';
import { formatDate } from '../lib/format';
import { useAsync } from '../lib/useAsync';

const ALL_EXERCISES: ExerciseId[] = ['squat', 'knee_flexion', 'shoulder_abduction'];

/** Пустой шаблон занятия по умолчанию. */
function emptyTemplate(seqNo: number): SessionTemplate {
  return {
    seq_no: seqNo,
    title: `Сессия ${seqNo}`,
    time_of_day: '08:00:00',
    days_of_week: [1, 3, 5],
    exercises: [
      { exercise_id: 'squat', sets: 3, reps_per_set: 10, order_in_session: 1 },
    ],
  };
}

/** ISO-дата «сегодня». */
function todayIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

interface EditorState {
  title: string;
  period_weeks: number;
  starts_on: string;
  templates: SessionTemplate[];
}

function initialEditor(detail: ProgramDetail | null): EditorState {
  if (detail && detail.templates.length > 0) {
    return {
      title: detail.assignment.title,
      period_weeks: detail.assignment.period_weeks,
      starts_on: detail.assignment.starts_on,
      templates: detail.templates.map((t) => ({
        seq_no: t.seq_no,
        title: t.title,
        time_of_day: t.time_of_day,
        days_of_week: [...t.days_of_week],
        exercises: t.exercises.map((e) => ({ ...e })),
      })),
    };
  }
  return {
    title: 'Реабилитация',
    period_weeks: 4,
    starts_on: todayIso(),
    templates: [emptyTemplate(1)],
  };
}

export function PatientProgramPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const { data, loading, error } = useAsync(() => api.program(id), [api, id]);
  const [editor, setEditor] = useState<EditorState>(() => initialEditor(null));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState<ProgramDetail | null>(null);

  useEffect(() => {
    if (data) setEditor(initialEditor(data));
  }, [data]);

  // Если программы нет — `data` = null, `error` содержит 404.
  const hasProgram = Boolean(data);
  const notAssigned = !loading && !hasProgram;
  const detail = saved ?? data;

  const totalSessions = useMemo(() => {
    // Приблизительная оценка: сумма шаблонов × дней × недель
    return editor.templates.reduce(
      (acc, t) => acc + t.days_of_week.length * editor.period_weeks,
      0,
    );
  }, [editor]);

  function updateTemplate(index: number, patch: Partial<SessionTemplate>) {
    setEditor((prev) => ({
      ...prev,
      templates: prev.templates.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    }));
  }

  function updateExercise(
    templateIndex: number,
    exerciseIndex: number,
    patch: Partial<TemplateExercise>,
  ) {
    setEditor((prev) => ({
      ...prev,
      templates: prev.templates.map((t, i) =>
        i === templateIndex
          ? {
            ...t,
            exercises: t.exercises.map((e, j) =>
              j === exerciseIndex ? { ...e, ...patch } : e,
            ),
          }
          : t,
      ),
    }));
  }

  function addTemplate() {
    setEditor((prev) => ({
      ...prev,
      templates: [...prev.templates, emptyTemplate(prev.templates.length + 1)],
    }));
  }

  function removeTemplate(index: number) {
    setEditor((prev) => ({
      ...prev,
      templates: prev.templates.filter((_, i) => i !== index),
    }));
  }

  function addExercise(templateIndex: number) {
    setEditor((prev) => ({
      ...prev,
      templates: prev.templates.map((t, i) =>
        i === templateIndex
          ? {
            ...t,
            exercises: [
              ...t.exercises,
              {
                exercise_id: 'squat' as ExerciseId,
                sets: 2,
                reps_per_set: 10,
                order_in_session: t.exercises.length + 1,
              },
            ],
          }
          : t,
      ),
    }));
  }

  function removeExercise(templateIndex: number, exerciseIndex: number) {
    setEditor((prev) => ({
      ...prev,
      templates: prev.templates.map((t, i) =>
        i === templateIndex
          ? {
            ...t,
            exercises: t.exercises
              .filter((_, j) => j !== exerciseIndex)
              .map((e, j) => ({ ...e, order_in_session: j + 1 })),
          }
          : t,
      ),
    }));
  }

  /** Валидация перед сохранением. */
  function validate(): string | null {
    if (!editor.title.trim()) return 'Укажите название программы';
    if (editor.templates.length === 0) return 'Добавьте хотя бы одну сессию';
    for (const [i, t] of editor.templates.entries()) {
      if (t.days_of_week.length === 0) {
        return `Сессия ${i + 1}: выберите хотя бы один день недели`;
      }
      if (t.exercises.length === 0) {
        return `Сессия ${i + 1}: добавьте хотя бы одно упражнение`;
      }
    }
    return null;
  }

  async function save() {
    const problem = validate();
    if (problem) {
      setSaveError(problem);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const payload: ProgramAssignInput = {
        title: editor.title.trim(),
        period_weeks: editor.period_weeks,
        starts_on: editor.starts_on,
        templates: editor.templates.map((t, i) => ({
          ...t,
          seq_no: i + 1,
          exercises: t.exercises.map((e, j) => ({ ...e, order_in_session: j + 1 })),
        })),
        future_action: hasProgram ? 'replace' : undefined,
      };
      const result = await api.assignProgram(id, payload);
      setSaved(result);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Не удалось сохранить программу');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Loading />;
  if (error && !notAssigned) return <ErrorBox message={error} />;

  return (
    <section>
      <Link className="back-link" to={`/patients/${id}`}>
        ← К пациенту
      </Link>
      <div className="page-head">
        <h1>Назначение программы</h1>
        <p className="page-sub">
          {notAssigned
            ? 'Программа ещё не назначена. Заполните форму и сохраните.'
            : `Текущая версия от ${formatDate(detail!.assignment.starts_on)}`}
        </p>
      </div>
      <PageTabs patientId={id} active="program" />

      {saveError && <ErrorBox message={saveError} />}

      {saved && (
        <div className="card">
          <h2>Программа сохранена</h2>
          <p className="card-note">
            Создано занятий: {saved.planned_sessions.length}. Сквозная нумерация
            начинается с {saved.planned_sessions[0]?.seq_no ?? 1}.
          </p>
        </div>
      )}

      <div className="card">
        <h2>Параметры</h2>
        <div className="form-grid">
          <label className="field">
            <span>Название программы</span>
            <input
              type="text"
              value={editor.title}
              onChange={(e) => setEditor((p) => ({ ...p, title: e.target.value }))}
              placeholder="Реабилитация колена"
            />
          </label>
          <label className="field">
            <span>Период, недель</span>
            <input
              type="number"
              min={1}
              max={52}
              value={editor.period_weeks}
              onChange={(e) =>
                setEditor((p) => ({ ...p, period_weeks: Number(e.target.value) || 1 }))
              }
            />
          </label>
          <label className="field">
            <span>Дата старта</span>
            <input
              type="date"
              value={editor.starts_on}
              onChange={(e) => setEditor((p) => ({ ...p, starts_on: e.target.value }))}
            />
          </label>
        </div>
      </div>

      {editor.templates.map((template, ti) => (
        <div className="card" key={ti}>
          <div className="template-head">
            <h2>Сессия {ti + 1}</h2>
            {editor.templates.length > 1 && (
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => removeTemplate(ti)}
              >
                Удалить сессию
              </button>
            )}
          </div>

          <div className="form-grid">
            <label className="field">
              <span>Название</span>
              <input
                type="text"
                value={template.title}
                onChange={(e) => updateTemplate(ti, { title: e.target.value })}
              />
            </label>
            <label className="field">
              <span>Время</span>
              <input
                type="time"
                value={template.time_of_day.slice(0, 5)}
                onChange={(e) => updateTemplate(ti, { time_of_day: `${e.target.value}:00` })}
              />
            </label>
          </div>

          <div className="field">
            <span>Дни недели</span>
            <DaysOfWeekPicker
              value={template.days_of_week}
              onChange={(days) => updateTemplate(ti, { days_of_week: days })}
            />
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Упражнение</th>
                  <th>Подходов</th>
                  <th>Повторов в подходе</th>
                  <th>Всего</th>
                  <th aria-label="Удалить" />
                </tr>
              </thead>
              <tbody>
                {template.exercises.map((exercise, ei) => (
                  <tr key={ei}>
                    <td>
                      <select
                        className="inline-select"
                        value={exercise.exercise_id}
                        onChange={(e) =>
                          updateExercise(ti, ei, { exercise_id: e.target.value as ExerciseId })
                        }
                      >
                        {ALL_EXERCISES.map((ex) => (
                          <option key={ex} value={ex}>
                            {exerciseTitle(ex)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        className="inline-input"
                        min={1}
                        max={10}
                        value={exercise.sets}
                        onChange={(e) =>
                          updateExercise(ti, ei, { sets: Number(e.target.value) || 1 })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        className="inline-input"
                        min={1}
                        max={50}
                        value={exercise.reps_per_set}
                        onChange={(e) =>
                          updateExercise(ti, ei, {
                            reps_per_set: Number(e.target.value) || 1,
                          })
                        }
                      />
                    </td>
                    <td className="td-number">
                      {exercise.sets * exercise.reps_per_set}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        onClick={() => removeExercise(ti, ei)}
                        aria-label="Удалить упражнение"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => addExercise(ti)}
          >
            + Упражнение
          </button>
        </div>
      ))}

      <div className="actions-row">
        <button type="button" className="btn btn-ghost" onClick={addTemplate}>
          + Добавить сессию
        </button>
      </div>

      <div className="card summary-card">
        <div>
          <span className="cell-secondary">Итого занятий за период</span>
          <div className="stat-value">{totalSessions}</div>
        </div>
        <div>
          <span className="cell-secondary">Сессий в шаблоне</span>
          <div className="stat-value">{editor.templates.length}</div>
        </div>
        <div>
          <span className="cell-secondary">Дни</span>
          <div className="cell-primary">
            {editor.templates.map((t) => daysLabel(t.days_of_week)).join(' · ')}
          </div>
        </div>
      </div>

      <div className="actions-row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={save}
          disabled={saving}
        >
          {saving ? 'Сохраняем…' : hasProgram ? 'Переназначить программу' : 'Назначить программу'}
        </button>
        <Link className="btn btn-ghost" to={`/patients/${id}`}>
          Отмена
        </Link>
      </div>

      {detail && detail.history.length > 1 && (
        <div className="card">
          <h2>История назначений</h2>
          <ul className="history-list">
            {detail.history.map((row) => (
              <li key={row.id}>
                <span className="cell-primary">{row.title}</span>
                <span className="cell-secondary">
                  {formatDate(row.starts_on)}
                  {row.ended_at ? ` — ${formatDate(row.ended_at)}` : ' — по настоящее время'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}