// Форма 7. Назначение программы: календарь дат + карточки занятий.

import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import type {
  ExerciseId,
  PlannedSession,
  ProgramAssignInput,
  ProgramDetail,
} from '../api/types';
import { ExerciseInfoModal } from '../components/ExerciseInfoModal';
import { MonthCalendar, type CalendarMark } from '../components/MonthCalendar';
import { PageTabs } from '../components/PageTabs';
import { ErrorBox, Loading } from '../components/ui';
import {
  addPlannedExercise,
  addPlannedSession,
  plannedByDate,
  removePlannedExercise,
  removePlannedSession,
  updatePlannedExercise,
  updatePlannedSession,
  weekdayName,
} from '../lib/calendar';
import { exerciseTitle } from '../lib/exercises';
import { formatDate } from '../lib/format';
import { useAsync } from '../lib/useAsync';

const ALL_EXERCISES: ExerciseId[] = [
  'squat',
  'knee_flexion',
  'shoulder_abduction',
];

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
  planned: PlannedSession[];
}

function initialEditor(detail: ProgramDetail | null): EditorState {
  if (detail) {
    return {
      title: detail.assignment.title,
      period_weeks: detail.assignment.period_weeks,
      starts_on: detail.assignment.starts_on,
      planned: detail.planned_sessions.map((session) => ({
        ...session,
        exercises: session.exercises.map((e) => ({ ...e })),
      })),
    };
  }
  return {
    title: 'Реабилитация',
    period_weeks: 4,
    starts_on: todayIso(),
    planned: [],
  };
}

export function PatientProgramPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const { data, loading, error } = useAsync(
    () => api.program(id).catch(() => null),
    [api, id],
  );

  const [editor, setEditor] = useState<EditorState>(() => initialEditor(null));
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState<ProgramDetail | null>(null);
  const [infoExercise, setInfoExercise] = useState<ExerciseId | null>(null);

  useEffect(() => {
    if (data) setEditor(initialEditor(data));
  }, [data]);

  const hasProgram = Boolean(data) || saved !== null;
  const detail = saved ?? data;

  const byDate = useMemo(() => plannedByDate(editor.planned), [editor.planned]);

  const marks = useMemo(() => {
    const map = new Map<string, CalendarMark[]>();
    for (const [date, list] of byDate) {
      map.set(
        date,
        list.map((session) => ({
          symbol: '●',
          tone: 'accent' as const,
          title: `${session.time_of_day.slice(0, 5)} · ${session.title ?? ''}`,
        })),
      );
    }
    return map;
  }, [byDate]);

  /** Клик по дню: есть занятия — убрать последнее, нет — добавить. */
  function pickDay(date: string) {
    setEditor((prev) => {
      const sessions = prev.planned.filter((s) => s.date === date);
      if (sessions.length > 0) {
        const last = sessions[sessions.length - 1];
        return { ...prev, planned: removePlannedSession(prev.planned, last.id) };
      }
      return {
        ...prev,
        planned: addPlannedSession(prev.planned, id, date, 'Тренировка'),
      };
    });
    setSaveError(null);
  }

  function addSession() {
    const date = editor.starts_on || todayIso();
    setEditor((prev) => ({
      ...prev,
      planned: addPlannedSession(prev.planned, id, date, 'Тренировка'),
    }));
  }

  function patchSession(sessionId: string, patch: Partial<PlannedSession>) {
    setEditor((prev) => ({
      ...prev,
      planned: updatePlannedSession(prev.planned, sessionId, patch),
    }));
    setSaveError(null);
  }

  function dropSession(sessionId: string) {
    setEditor((prev) => ({
      ...prev,
      planned: removePlannedSession(prev.planned, sessionId),
    }));
  }

  function patchExercise(
    sessionId: string,
    index: number,
    patch: Partial<PlannedSession['exercises'][number]>,
  ) {
    setEditor((prev) => ({
      ...prev,
      planned: updatePlannedExercise(prev.planned, sessionId, index, patch),
    }));
  }

  function addExercise(sessionId: string) {
    setEditor((prev) => ({
      ...prev,
      planned: addPlannedExercise(prev.planned, sessionId),
    }));
  }

  function dropExercise(sessionId: string, index: number) {
    setEditor((prev) => ({
      ...prev,
      planned: removePlannedExercise(prev.planned, sessionId, index),
    }));
  }

  function validate(): string | null {
    if (!editor.title.trim()) return 'Укажите название программы';
    if (editor.planned.length === 0)
      return 'Добавьте хотя бы одно занятие в календаре';
    for (const [i, session] of editor.planned.entries()) {
      if (session.exercises.length === 0) {
        return `Занятие ${i + 1}: добавьте хотя бы одно упражнение`;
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
        templates: [],
        planned_sessions: editor.planned,
        future_action: hasProgram ? 'replace' : undefined,
      };
      const result = await api.assignProgram(id, payload);
      setSaved(result);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Не удалось сохранить программу',
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;

  return (
    <section>
      <Link className="back-link" to={`/patients/${id}`}>
        ← К пациенту
      </Link>
      <div className="page-head">
        <h1>Назначение программы</h1>
        <p className="page-sub">
          {detail
            ? `Текущая версия от ${formatDate(detail.assignment.starts_on)}`
            : 'Программа ещё не назначена. Отметьте даты в календаре и сохраните.'}
        </p>
      </div>
      <PageTabs patientId={id} active="program" />

      {saveError && <ErrorBox message={saveError} />}

      {saved && (
        <div className="card">
          <h2>Программа сохранена</h2>
          <p className="card-note">
            Занятий в плане: {saved.planned_sessions.length}. Сквозная нумерация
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
              onChange={(e) =>
                setEditor((p) => ({ ...p, title: e.target.value }))
              }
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
                setEditor((p) => ({
                  ...p,
                  period_weeks: Number(e.target.value) || 1,
                }))
              }
            />
          </label>
          <label className="field">
            <span>Дата старта</span>
            <input
              type="date"
              value={editor.starts_on}
              onChange={(e) =>
                setEditor((p) => ({ ...p, starts_on: e.target.value }))
              }
            />
          </label>
        </div>
      </div>

      <div className="card">
        <h2>Календарь назначений</h2>
        <MonthCalendar
          year={month.year}
          month={month.month}
          onChangeMonth={setMonth}
          marks={marks}
          onPickDay={pickDay}
          hint="Клик по пустому дню — добавить занятие. Клик по дню с точками — убрать последнее занятие этого дня."
          footer={
            <>
              <span>● — назначено занятие</span>
              <span>Всего занятий: {editor.planned.length}</span>
            </>
          }
        />
      </div>

      <div className="card">
        <div className="template-head">
          <h2>Занятия</h2>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={addSession}
          >
            + Добавить занятие
          </button>
        </div>

        {editor.planned.length === 0 && (
          <p className="muted-note">
            Занятий пока нет. Отметьте дни в календаре выше.
          </p>
        )}

        {editor.planned.map((session) => (
          <div className="day-group" key={session.id} style={{ marginBottom: 12 }}>
            <div className="template-head day-head">
              <h2>
                {session.seq_no}. {session.title || 'Занятие'}
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => dropSession(session.id)}
              >
                Удалить
              </button>
            </div>
            <div className="day-session">
              <div className="form-grid">
                <label className="field">
                  <span>Название</span>
                  <input
                    type="text"
                    value={session.title ?? ''}
                    onChange={(e) =>
                      patchSession(session.id, { title: e.target.value })
                    }
                  />
                </label>
                <label className="field">
                  <span>Дата</span>
                  <input
                    type="date"
                    value={session.date}
                    onChange={(e) =>
                      patchSession(session.id, { date: e.target.value })
                    }
                  />
                </label>
                <label className="field">
                  <span>День недели</span>
                  <input type="text" value={weekdayName(session.date)} readOnly />
                </label>
                <label className="field">
                  <span>Время</span>
                  <input
                    type="time"
                    value={session.time_of_day.slice(0, 5)}
                    onChange={(e) =>
                      patchSession(session.id, {
                        time_of_day: `${e.target.value}:00`,
                      })
                    }
                  />
                </label>
              </div>

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Упражнение</th>
                      <th>Подходов</th>
                      <th>Повторов</th>
                      <th>Всего</th>
                      <th>Описание</th>
                      <th aria-label="Удалить" />
                    </tr>
                  </thead>
                  <tbody>
                    {session.exercises.map((exercise, index) => (
                      <tr key={`${session.id}-${index}`}>
                        <td>
                          <select
                            className="inline-select"
                            value={exercise.exercise_id}
                            onChange={(e) =>
                              patchExercise(session.id, index, {
                                exercise_id: e.target.value as ExerciseId,
                              })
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
                              patchExercise(session.id, index, {
                                sets: Number(e.target.value) || 1,
                              })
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
                              patchExercise(session.id, index, {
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
                            onClick={() => setInfoExercise(exercise.exercise_id)}
                            title="Описание упражнения"
                          >
                            →
                          </button>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-ghost btn-small"
                            onClick={() => dropExercise(session.id, index)}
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
                onClick={() => addExercise(session.id)}
              >
                + Упражнение
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="actions-row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={save}
          disabled={saving}
        >
          {saving
            ? 'Сохраняем…'
            : hasProgram
              ? 'Переназначить программу'
              : 'Назначить программу'}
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
                  {row.ended_at
                    ? ` — ${formatDate(row.ended_at)}`
                    : ' — по настоящее время'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {infoExercise && (
        <ExerciseInfoModal
          exerciseId={infoExercise}
          onClose={() => setInfoExercise(null)}
        />
      )}
    </section>
  );
}