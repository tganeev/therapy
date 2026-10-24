// Форма 7. Назначение программы: календарь дат + карточки занятий.

import { useCallback, useEffect, useMemo, useState } from 'react';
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
  formatPeriod,
  hasTimeConflict,
  isWithinPeriod,
  nextFreeTime,
  plannedByDate,
  removePlannedExercise,
  removePlannedSession,
  updatePlannedExercise,
  updatePlannedSession,
  validatePlan,
  weekdayName,
} from '../lib/calendar';
import { exerciseTitle } from '../lib/exercises';
import { formatDate } from '../lib/format';
import { orNullOn404 } from '../lib/api-errors';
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
    // 404 = «программы ещё нет» (нормальный первый вход),
    // остальные ошибки пробрасываем — иначе врач может перезаписать
    // существующую программу, приняв сбой сети за её отсутствие.
    () => orNullOn404(api.program(id)),
    [api, id],
  );

  const [editor, setEditor] = useState<EditorState>(() => initialEditor(null));
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Ошибки плана показываем после попытки сохранить или когда план уже
  // непустой — иначе пустая новая программа встречает врача красной плашкой.
  const [showPlanErrors, setShowPlanErrors] = useState(false);
  const [saved, setSaved] = useState<ProgramDetail | null>(null);
  const [infoExercise, setInfoExercise] = useState<ExerciseId | null>(null);

  useEffect(() => {
    if (!data) return;
    setEditor(initialEditor(data));
    // Открываем календарь на месяце старта программы, а не на текущем:
    // для программы, назначенной на будущее, иначе виден пустой месяц.
    const [year, month] = data.assignment.starts_on.split('-').map(Number);
    if (year && month) setMonth({ year, month });
  }, [data]);

  const hasProgram = Boolean(data) || saved !== null;
  const detail = saved ?? data;

  const byDate = useMemo(() => plannedByDate(editor.planned), [editor.planned]);

  /** Живая проверка: ошибки блокируют сохранение, предупреждения — нет. */
  const planCheck = useMemo(
    () =>
      validatePlan(editor.planned, {
        startsOn: editor.starts_on,
        periodWeeks: editor.period_weeks,
      }),
    [editor.planned, editor.starts_on, editor.period_weeks],
  );

  /** Дата вне периода программы — серая в календаре. */
  const disabledDate = useCallback(
    (date: string) =>
      !isWithinPeriod(date, editor.starts_on, editor.period_weeks),
    [editor.starts_on, editor.period_weeks],
  );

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

  /**
   * Добавляет занятие на дату в первое свободное время.
   * Свободное время вычисляется до вставки и передаётся в addPlannedSession:
   * иначе «доправка» по времени 08:00 задевала бы уже существующее занятие.
   */
  function addSessionOn(date: string) {
    setEditor((prev) => ({
      ...prev,
      planned: addPlannedSession(
        prev.planned,
        id,
        date,
        'Тренировка',
        nextFreeTime(prev.planned, date),
      ),
    }));
    setSaveError(null);
  }

  /** Клик по дню: есть занятия — убрать последнее, нет — добавить. */
  function pickDay(date: string) {
    if (date < todayIso()) {
      setSaveError(
        `Нельзя добавить занятие в прошедшую дату (${formatDate(date)}). Выберите сегодня или позже.`,
      );
      return;
    }
    const sessions = editor.planned.filter((s) => s.date === date);
    if (sessions.length > 0) {
      const last = sessions[sessions.length - 1];
      setEditor((prev) => ({
        ...prev,
        planned: removePlannedSession(prev.planned, last.id),
      }));
      setSaveError(null);
      return;
    }
    addSessionOn(date);
  }

  function addSession() {
    addSessionOn(editor.starts_on || todayIso());
  }

  function patchSession(sessionId: string, patch: Partial<PlannedSession>) {
    const current = editor.planned.find((s) => s.id === sessionId);
    const nextDate = patch.date ?? current?.date ?? '';
    const nextTime = patch.time_of_day ?? current?.time_of_day ?? '';

    if (nextDate && nextTime) {
      const conflict = hasTimeConflict(
        editor.planned,
        nextDate,
        nextTime,
        sessionId,
      );
      if (conflict) {
        // Проверка — до setEditor и без side-effect внутри updater:
        // иначе сообщение тут же затиралось безусловным setSaveError(null).
        setSaveError(
          `На ${formatDate(nextDate)} уже есть занятие в ${nextTime.slice(0, 5)} («${conflict.title ?? 'без названия'}»). Выберите другое время.`,
        );
        return;
      }
    }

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
    // Ошибки плана (пересечения, занятия без упражнений) уже показаны
    // над формой — сохранять с ними нельзя.
    if (planCheck.errors.length > 0) {
      return `Исправьте план: ${planCheck.errors.join('; ')}`;
    }
    return null;
  }

  async function save() {
    setShowPlanErrors(true);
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

      {planCheck.errors.length > 0 &&
        (showPlanErrors || editor.planned.length > 0) && (
        <div className="plan-errors">
          <ErrorBox
            message={`Исправьте перед сохранением: ${planCheck.errors.join('; ')}`}
          />
        </div>
      )}

      {planCheck.warnings.length > 0 && (
        <div className="plan-warnings">
          <strong>Обратите внимание</strong>
          <ul>
            {planCheck.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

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
          isDateDisabled={disabledDate}
          hint={`Клик по дню — добавить занятие, по дню с точками — убрать. Период программы: ${formatPeriod(editor.starts_on, editor.period_weeks)}. Серые дни — вне периода.`}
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