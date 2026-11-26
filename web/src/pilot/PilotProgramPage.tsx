import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBox, Loading } from '../components/ui';
import { useAsync } from '../lib/useAsync';
import {
  DIFFICULTY_LABELS,
  complexesTotal,
  defaultSettings,
  exercisesTotal,
  normalizeSettings,
  PROGRAM_DESCRIPTION,
  PROGRAM_TITLE,
  repsPerComplex,
  THRESHOLDS_BY_DIFFICULTY,
  THRESHOLD_FIELDS,
} from './programSettings';
import { usePilotApi } from './usePilotApi';
import type {
  RehabDifficulty,
  RehabExerciseSettings,
  RehabProgramSettings,
  RehabThresholds,
} from './types';

function isoToday(): string {
  const date = new Date();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function PilotProgramPage() {
  const { id = '' } = useParams();
  const api = usePilotApi();
  const navigate = useNavigate();
  const [startDate, setStartDate] = useState(isoToday);
  const [settings, setSettings] = useState<RehabProgramSettings>(() => defaultSettings());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patient = useAsync(() => api.patient(id), [api, id]);
  const program = useAsync(() => api.program(id), [api, id]);

  useEffect(() => {
    if (!program.data) return;
    setSettings(normalizeSettings(program.data.settings));
    if (program.data.assigned_at) {
      setStartDate(program.data.assigned_at);
    }
  }, [program.data]);

  function patchExercise(index: number, patch: Partial<RehabExerciseSettings>) {
    setSettings((previous) => ({
      ...previous,
      exercises: previous.exercises.map((exercise, current) =>
        current === index ? { ...exercise, ...patch } : exercise
      ),
    }));
  }

  function patchThreshold(index: number, key: keyof RehabThresholds, value: number) {
    setSettings((previous) => ({
      ...previous,
      exercises: previous.exercises.map((exercise, current) =>
        current === index
          ? {
              ...exercise,
              custom_thresholds: { ...exercise.custom_thresholds, [key]: value },
            }
          : exercise
      ),
    }));
  }

  function changeDifficulty(index: number, difficulty: RehabDifficulty) {
    patchExercise(index, {
      difficulty,
      custom_thresholds: { ...THRESHOLDS_BY_DIFFICULTY[difficulty] },
    });
  }

  function toggleCustom(index: number, enabled: boolean) {
    const exercise = settings.exercises[index];
    patchExercise(index, {
      use_custom_thresholds: enabled,
      custom_thresholds: enabled
        ? { ...THRESHOLDS_BY_DIFFICULTY[exercise.difficulty] }
        : exercise.custom_thresholds,
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.assignProgram(id, { start_date: startDate, settings });
      navigate(`/patients/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось назначить программу');
    } finally {
      setBusy(false);
    }
  }

  if (patient.loading || program.loading) return <Loading />;
  if (patient.error) return <ErrorBox message={patient.error} />;
  if (program.error) return <ErrorBox message={program.error} />;

  return (
    <section>
      <Link className="back-link" to={`/patients/${id}`}>← К пациенту</Link>
      <div className="page-head">
        <h1>Назначение программы</h1>
        <p className="page-sub">
          {patient.data?.full_name} · {PROGRAM_TITLE}
        </p>
      </div>

      {error && <ErrorBox message={error} />}

      <form className="card form-card" onSubmit={submit}>
        <h2>{PROGRAM_TITLE}</h2>
        <p className="card-note">{PROGRAM_DESCRIPTION}</p>

        <div className="form-grid">
          <label className="field">
            <span>Дата начала</span>
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              required
            />
          </label>
          <label className="field">
            <span>Длительность, дней</span>
            <input
              type="number"
              min={1}
              max={365}
              value={settings.duration_days}
              onChange={(event) =>
                setSettings((previous) => ({
                  ...previous,
                  duration_days: clamp(Number(event.target.value) || 1, 1, 365),
                }))
              }
              required
            />
          </label>
        </div>

        <div className="pilot-program-summary">
          <span>Комплексов: {complexesTotal(settings)}</span>
          <span>Упражнений: {exercisesTotal(settings)}</span>
          <span>Повторений в комплексе: {repsPerComplex(settings)}</span>
        </div>

        <h3>Настройки упражнений</h3>
        <p className="card-note">
          Настройки совпадают с мобильным приложением: подходы, повторы, отдых,
          сложность и пороги распознавания.
        </p>

        {settings.exercises.map((exercise, index) => (
          <details className="pilot-exercise-card" key={exercise.exercise_id}>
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
                    patchExercise(index, {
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
                    patchExercise(index, {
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
                    patchExercise(index, {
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
                    changeDifficulty(index, event.target.value as RehabDifficulty)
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
                onChange={(event) => toggleCustom(index, event.target.checked)}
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
                          patchThreshold(index, field.key, clamp(parsed, field.min, field.max));
                        }
                      }}
                    />
                  </label>
                ))}
              </div>
            ) : (
              <p className="card-note">
                Пороги определяются выбранным уровнем сложности.
              </p>
            )}
          </details>
        ))}

        <div className="actions-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Назначаем…' : 'Назначить'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setSettings(defaultSettings())}
          >
            Сбросить настройки
          </button>
          <Link className="btn btn-ghost" to={`/patients/${id}`}>Отмена</Link>
        </div>
      </form>
    </section>
  );
}
