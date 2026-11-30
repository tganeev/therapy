import { useState } from 'react';
import {
  complexesTotal,
  defaultExercise,
  DIFFICULTY_LABELS,
  enabledSlots,
  EXERCISE_OPTIONS,
  exercisesTotal,
  PROGRAM_DESCRIPTION,
  PROGRAM_TITLE,
  repsForComplex,
  SLOTS,
  THRESHOLDS_BY_DIFFICULTY,
  THRESHOLD_FIELDS,
  withMeasurementLast,
} from './programSettings';
import type {
  RehabDifficulty,
  RehabExerciseSettings,
  RehabProgramSettings,
  RehabThresholds,
  Slot,
} from './types';

interface ProgramEditorProps {
  settings: RehabProgramSettings;
  onChange: (settings: RehabProgramSettings) => void;
  onReset: () => void;
  onPrimary: () => void;
  primaryLabel: string;
  busy?: boolean;
  busyLabel?: string;
  badge?: string;
  badgeActive?: boolean;
  subtitle: string;
  showStartDate?: boolean;
  startDate?: string;
  onStartDateChange?: (value: string) => void;
  onSettingsSave?: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function pluralExercises(count: number): string {
  return `${count} ${count === 1 ? 'упражнение' : count < 5 ? 'упражнения' : 'упражнений'}`;
}

export function ProgramEditor({
  settings,
  onChange,
  onReset,
  onPrimary,
  primaryLabel,
  busy = false,
  busyLabel = 'Сохраняем…',
  badge,
  badgeActive = false,
  subtitle,
  showStartDate = false,
  startDate = '',
  onStartDateChange,
  onSettingsSave,
}: ProgramEditorProps) {
  const [showDetails, setShowDetails] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [exerciseToAdd, setExerciseToAdd] = useState<Record<Slot, string>>({
    morning: '',
    day: '',
    evening: '',
  });
  const [error, setError] = useState<string | null>(null);

  function patchComplexExercise(slot: Slot, index: number, patch: Partial<RehabExerciseSettings>) {
    onChange({
      ...settings,
      complexes: {
        ...settings.complexes,
        [slot]: {
          ...settings.complexes[slot],
          exercises: settings.complexes[slot].exercises.map((exercise, current) =>
            current === index ? { ...exercise, ...patch } : exercise
          ),
        },
      },
    });
  }

  function patchThreshold(
    slot: Slot,
    index: number,
    key: keyof RehabThresholds,
    value: number,
  ) {
    const exercise = settings.complexes[slot].exercises[index];
    patchComplexExercise(slot, index, {
      custom_thresholds: { ...exercise.custom_thresholds, [key]: value },
    });
  }

  function changeDifficulty(slot: Slot, index: number, difficulty: RehabDifficulty) {
    patchComplexExercise(slot, index, {
      difficulty,
      custom_thresholds: { ...THRESHOLDS_BY_DIFFICULTY[difficulty] },
    });
  }

  function toggleCustom(slot: Slot, index: number, enabled: boolean) {
    const exercise = settings.complexes[slot].exercises[index];
    patchComplexExercise(slot, index, {
      use_custom_thresholds: enabled,
      custom_thresholds: enabled
        ? { ...THRESHOLDS_BY_DIFFICULTY[exercise.difficulty] }
        : exercise.custom_thresholds,
    });
  }

  function toggleComplex(slot: Slot, enabled: boolean) {
    const active = enabledSlots(settings);
    if (!enabled && active.length === 1 && active[0] === slot) {
      setError('Нужно оставить хотя бы один комплекс.');
      return;
    }
    setError(null);
    onChange({
      ...settings,
      complexes: {
        ...settings.complexes,
        [slot]: { ...settings.complexes[slot], enabled },
      },
    });
  }

  function addExercise(slot: Slot) {
    const used = new Set(settings.complexes[slot].exercises.map((item) => item.exercise_id));
    const option =
      EXERCISE_OPTIONS.find((item) => item.id === exerciseToAdd[slot] && !used.has(item.id)) ??
      EXERCISE_OPTIONS.find((item) => !used.has(item.id));
    if (!option) return;
    const template =
      SLOTS.map(({ key }) => settings.complexes[key].exercises.find(
        (item) => item.exercise_id === option.id,
      )).find((item) => item !== undefined) ?? defaultExercise(option.id);
    if (!template) return;
    onChange({
      ...settings,
      complexes: {
        ...settings.complexes,
        [slot]: {
          ...settings.complexes[slot],
          exercises: withMeasurementLast([
            ...settings.complexes[slot].exercises,
            template as RehabExerciseSettings,
          ]),
        },
      },
    });
    setExerciseToAdd((previous) => ({ ...previous, [slot]: '' }));
  }

  function removeExercise(slot: Slot, index: number) {
    const exercises = settings.complexes[slot].exercises.filter((_, current) => current !== index);
    if (settings.complexes[slot].enabled && exercises.length === 0) return;
    onChange({
      ...settings,
      complexes: {
        ...settings.complexes,
        [slot]: { ...settings.complexes[slot], exercises },
      },
    });
  }

  function finishSettings() {
    onSettingsSave?.();
    setShowSettings(false);
  }

  const active = enabledSlots(settings);

  return (
    <>
      {error && <div className="error-box">{error}</div>}

      <div className="card pilot-program-card">
        <div className="pilot-program-card-main">
          <div className="pilot-program-icon" aria-hidden="true">✋</div>
          <div className="pilot-program-card-body">
            <div className="pilot-program-top-row">
              <h2>{PROGRAM_TITLE}</h2>
              {badge && (
                <span className={`pilot-badge${badgeActive ? ' pilot-badge--active' : ''}`}>
                  {badge}
                </span>
              )}
            </div>
            <p className="card-note">{PROGRAM_DESCRIPTION}</p>
            <div className="pilot-program-chips">
              <span>{settings.duration_days} дней</span>
              <span>{active.length} комплекса</span>
              <span>{pluralExercises(exercisesTotal(settings) / settings.duration_days)}</span>
            </div>
          </div>
        </div>
        <div className="actions-row">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => { setShowDetails((value) => !value); setShowSettings(false); }}
          >
            {showDetails ? 'Скрыть детали' : 'Подробнее'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => { setShowSettings((value) => !value); setShowDetails(false); }}
          >
            {showSettings ? 'Скрыть настройки' : 'Настроить программу'}
          </button>
          <button type="button" className="btn btn-primary" onClick={onPrimary} disabled={busy}>
            {busy ? busyLabel : primaryLabel}
          </button>
        </div>
      </div>

      {showDetails && (
        <div className="card pilot-program-details">
          <h2>Детали программы</h2>
          <div className="pilot-detail-grid">
            <div><span>Длительность</span><strong>{settings.duration_days} дней</strong></div>
            <div><span>Комплексов в день</span><strong>{active.length}</strong></div>
            <div><span>Упражнений за курс</span><strong>{exercisesTotal(settings)}</strong></div>
            <div><span>Всего комплексов</span><strong>{complexesTotal(settings)}</strong></div>
          </div>
          {SLOTS.filter(({ key }) => settings.complexes[key].enabled).map(({ key, title, time }) => (
            <div className="pilot-complex-summary" key={key}>
              <h3>{title} · {time}</h3>
              <p className="card-note">Повторений в комплексе: {repsForComplex(settings, key)}</p>
              <div className="pilot-exercise-pills">
                {settings.complexes[key].exercises.map((exercise) => (
                  <span key={exercise.exercise_id}>
                    {exercise.name} · {exercise.sets}×{exercise.reps}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showSettings && (
        <div className="card form-card pilot-program-settings">
          <h2>Настройки программы</h2>
          <p className="card-note">{subtitle}</p>
          <div className="form-grid">
            {showStartDate && (
              <label className="field">
                <span>Дата начала</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(event) => onStartDateChange?.(event.target.value)}
                />
              </label>
            )}
            <label className="field">
              <span>Длительность, дней</span>
              <input
                type="number"
                min={1}
                max={365}
                value={settings.duration_days}
                onChange={(event) =>
                  onChange({
                    ...settings,
                    duration_days: clamp(Number(event.target.value) || 1, 1, 365),
                  })
                }
              />
            </label>
          </div>

          <h3>Комплексы</h3>
          <div className="pilot-complex-toggles">
            {SLOTS.map(({ key, title, time }) => (
              <label className="pilot-complex-toggle" key={key}>
                <input
                  type="checkbox"
                  checked={settings.complexes[key].enabled}
                  onChange={(event) => toggleComplex(key, event.target.checked)}
                />
                <span>{title} · {time}</span>
              </label>
            ))}
          </div>

          {SLOTS.map(({ key, title, time }) => {
            const complex = settings.complexes[key];
            const unused = EXERCISE_OPTIONS.filter(
              (option) => !complex.exercises.some((item) => item.exercise_id === option.id),
            );
            return (
              <section className="pilot-complex-editor" key={key}>
                <div className="pilot-complex-editor-head">
                  <h4>{title} · {time}</h4>
                  <span className="pilot-complex-state">
                    {complex.enabled ? `${complex.exercises.length} упражнений` : 'Выключен'}
                  </span>
                </div>
                {!complex.enabled ? (
                  <p className="card-note">Комплекс не будет добавлен в расписание.</p>
                ) : (
                  <>
                    {complex.exercises.map((exercise, index) => (
                      <div className="pilot-exercise-row" key={exercise.exercise_id}>
                        <details className="pilot-exercise-card">
                          <summary>
                            {exercise.name} · {exercise.sets}×{exercise.reps}, отдых {exercise.rest_seconds} с ·{' '}
                            {DIFFICULTY_LABELS[exercise.difficulty]}
                          </summary>
                          <div className="form-grid">
                            <label className="field">
                              <span>Подходы</span>
                              <input
                                type="number"
                                min={1}
                                max={20}
                                value={exercise.sets}
                                onChange={(event) =>
                                  patchComplexExercise(key, index, {
                                    sets: clamp(Number(event.target.value) || 1, 1, 20),
                                  })
                                }
                              />
                            </label>
                            <label className="field">
                              <span>Повторы в подходе</span>
                              <input
                                type="number"
                                min={1}
                                max={50}
                                value={exercise.reps}
                                onChange={(event) =>
                                  patchComplexExercise(key, index, {
                                    reps: clamp(Number(event.target.value) || 1, 1, 50),
                                  })
                                }
                              />
                            </label>
                            <label className="field">
                              <span>Отдых, сек</span>
                              <input
                                type="number"
                                min={0}
                                max={300}
                                value={exercise.rest_seconds}
                                onChange={(event) =>
                                  patchComplexExercise(key, index, {
                                    rest_seconds: clamp(Number(event.target.value) || 0, 0, 300),
                                  })
                                }
                              />
                            </label>
                            <label className="field">
                              <span>Сложность</span>
                              <select
                                value={exercise.difficulty}
                                onChange={(event) =>
                                  changeDifficulty(key, index, event.target.value as RehabDifficulty)
                                }
                              >
                                {(Object.keys(DIFFICULTY_LABELS) as RehabDifficulty[]).map((difficulty) => (
                                  <option key={difficulty} value={difficulty}>
                                    {DIFFICULTY_LABELS[difficulty]}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <label className="pilot-checkbox">
                            <input
                              type="checkbox"
                              checked={exercise.use_custom_thresholds}
                              onChange={(event) => toggleCustom(key, index, event.target.checked)}
                            />
                            <span>Свои пороги распознавания</span>
                          </label>
                          {exercise.use_custom_thresholds ? (
                            <div className="form-grid pilot-thresholds">
                              {THRESHOLD_FIELDS.map((field) => (
                                <label className="field" key={field.key}>
                                  <span>{field.label}</span>
                                  <input
                                    type="number"
                                    min={field.min}
                                    max={field.max}
                                    step={field.step}
                                    value={exercise.custom_thresholds[field.key]}
                                    onChange={(event) => {
                                      const parsed = Number(event.target.value);
                                      if (Number.isFinite(parsed)) {
                                        patchThreshold(key, index, field.key, clamp(parsed, field.min, field.max));
                                      }
                                    }}
                                  />
                                </label>
                              ))}
                            </div>
                          ) : (
                            <p className="card-note">Пороги определяются выбранным уровнем сложности.</p>
                          )}
                        </details>
                        <button
                          type="button"
                          className="btn btn-ghost btn-small"
                          onClick={() => removeExercise(key, index)}
                          disabled={complex.exercises.length === 1}
                          title={complex.exercises.length === 1 ? 'Нужно оставить одно упражнение' : 'Удалить упражнение'}
                        >
                          Удалить
                        </button>
                      </div>
                    ))}
                    <div className="pilot-add-exercise">
                      <select
                        value={exerciseToAdd[key]}
                        onChange={(event) =>
                          setExerciseToAdd((previous) => ({ ...previous, [key]: event.target.value }))
                        }
                        disabled={unused.length === 0}
                      >
                        <option value="">
                          {unused.length === 0 ? 'Все упражнения добавлены' : 'Выберите упражнение'}
                        </option>
                        {unused.map((option) => (
                          <option key={option.id} value={option.id}>{option.name}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-ghost btn-small"
                        onClick={() => addExercise(key)}
                        disabled={unused.length === 0}
                      >
                        + Добавить упражнение
                      </button>
                    </div>
                  </>
                )}
              </section>
            );
          })}

          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={finishSettings}>
              Сохранить настройки
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => { onReset(); setError(null); }}
            >
              Сбросить настройки
            </button>
          </div>
        </div>
      )}
    </>
  );
}
