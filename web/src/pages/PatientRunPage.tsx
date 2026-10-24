// Форма 13. Экран выполнения тренировки (симуляция без камеры).

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth, useApi } from '../auth/AuthContext';
import type { ExerciseId, WorkoutView } from '../api/types';
import { ExerciseInfoModal } from '../components/ExerciseInfoModal';
import { ErrorBox, Loading } from '../components/ui';
import {
  EXERCISE_CONFIGS,
  exerciseTitle,
  promptText,
} from '../lib/exercises';
import { formatDuration } from '../lib/format';
import { useAsync } from '../lib/useAsync';

/** Секунд на один повтор в симуляции. */
const SECONDS_PER_REP = 2.5;

/**
 * Подсказка для текущего движения.
 *
 * Раньше брали `prompts.depth` — а он есть только у приседа, поэтому для
 * плеча и сгибания колена пациент видел бессмысленную заглушку.
 * Теперь берём ключ из `rep_quality.on_incorrect.prompt` (он есть у всех
 * упражнений) и разворачиваем через единый источник текстов.
 */
function exercisePrompt(exerciseId: ExerciseId): string {
  const config = EXERCISE_CONFIGS[exerciseId];
  const key = config?.rep_quality.on_incorrect.prompt;
  if (!key) return 'Выполняйте упражнение в спокойном темпе';
  return promptText(exerciseId, key);
}

export function PatientRunPage() {
  const { plannedId = '' } = useParams();
  const navigate = useNavigate();
  const { patientId } = useAuth();
  const api = useApi();
  const workoutsQuery = useAsync(
    () => (patientId ? api.workouts(patientId) : Promise.resolve([])),
    [api, patientId],
  );

  const workout: WorkoutView | undefined = workoutsQuery.data?.find(
    (w) => w.planned_id === plannedId,
  );

  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [reps, setReps] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [paused, setPaused] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const exercises = workout?.exercises ?? [];
  const current = exercises[exerciseIndex];
  const target = current?.planned_reps ?? 0;
  const totalTarget = useMemo(
    () => exercises.reduce((acc, e) => acc + e.planned_reps, 0),
    [exercises],
  );
  const totalDone = useMemo(() => {
    const before = exercises
      .slice(0, exerciseIndex)
      .reduce((acc, e) => acc + e.planned_reps, 0);
    return before + reps;
  }, [exercises, exerciseIndex, reps]);

  // Таймер — отдельно от счётчика повторов.
  useEffect(() => {
    if (paused || !current) return;
    const tick = setInterval(() => {
      setElapsedMs((prev) => prev + 250);
    }, 250);
    return () => clearInterval(tick);
  }, [paused, current]);

  // «Повторы» — симуляция, камеры в веб-версии нет.
  useEffect(() => {
    if (paused || !current || target <= 0) return;
    const repTimer = setInterval(() => {
      setReps((prev) => Math.min(target, prev + 1));
    }, SECONDS_PER_REP * 1000);
    return () => clearInterval(repTimer);
  }, [paused, current, target]);

  // Переход к следующему упражнению — отдельным эффектом, а не внутри
  // updater'а setReps: StrictMode вызывает updater дважды, и
  // setExerciseIndex успевал перескочить через упражнение.
  useEffect(() => {
    if (!current || target <= 0 || reps < target) return;
    if (exerciseIndex + 1 >= exercises.length) return;
    setExerciseIndex((index) => index + 1);
    setReps(0);
  }, [current, target, reps, exerciseIndex, exercises.length]);

  /**
   * Сколько повторов сделано по упражнению с индексом `index`.
   * Пройденные упражнения считаем выполненными полностью, текущее — по
   * счётчику, будущие — нулю. Симуляция переключает упражнение только
   * после достижения цели, поэтому это соответствует реальному прогрессу.
   */
  function completedReps(index: number): number {
    if (index < exerciseIndex) return exercises[index]?.planned_reps ?? 0;
    if (index === exerciseIndex) return reps;
    return 0;
  }

  /**
   * Завершение тренировки: сохраняем результат по каждому упражнению,
   * чтобы он появился у врача (форма 9/10) и в карточке занятия.
   * Раньше кнопка просто уводила на другую страницу — цикл
   * «пациент занимается → врач видит» был разорван.
   */
  async function finish() {
    if (!workout || !patientId) return;
    setSaveError(null);

    const done = exercises
      .map((exercise, index) => ({ exercise, reps: completedReps(index) }))
      .filter((row) => row.reps > 0);

    if (done.length === 0) {
      // Ничего не выполнено — просто возвращаемся, без ложного «сохранено».
      navigate(`/patient/workouts/${workout.planned_id}`);
      return;
    }

    setSaving(true);
    try {
      for (const row of done) {
        await api.saveSession({
          patient_id: patientId,
          exercise_id: row.exercise.exercise_id,
          total_reps: row.reps,
          // В симуляции все повторы считаются корректными.
          correct_reps: row.reps,
          duration_ms: Math.max(
            1000,
            Math.round(row.reps * SECONDS_PER_REP * 1000),
          ),
        });
      }
      navigate(`/patient/workouts/${workout.planned_id}`);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Не удалось сохранить тренировку',
      );
    } finally {
      setSaving(false);
    }
  }

  if (workoutsQuery.loading) return <Loading />;
  if (workoutsQuery.error) return <ErrorBox message={workoutsQuery.error} />;
  if (!workout) return <ErrorBox message="Тренировка не найдена" />;
  if (!current) {
    return (
      <section>
        <Link className="back-link" to="/patient">
          ← Мои тренировки
        </Link>
        <ErrorBox message="В этой тренировке нет упражнений" />
      </section>
    );
  }

  const prompt = exercisePrompt(current.exercise_id);

  return (
    <section className="run-page">
      <div className="run-head">
        <div>
          <Link className="back-link" to="/patient">
            ← Мои тренировки
          </Link>
          <h1>{exerciseTitle(current.exercise_id)}</h1>
          <p className="page-sub">
            Симуляция выполнения: камера и распознавание позы доступны в
            Android-приложении.
          </p>
        </div>
        <div className="run-stats">
          <span>⚡ {totalDone}/{totalTarget}</span>
          <span>⏱ {formatDuration(elapsedMs)}</span>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => setShowInfo(true)}
          >
            Техника выполнения
          </button>
        </div>
      </div>

      <div className="run-video">
        <SkeletonPreview />
        <div className="run-controls">
          <button
            type="button"
            className="btn btn-small"
            onClick={() => setPaused((v) => !v)}
            aria-label={paused ? 'Продолжить' : 'Пауза'}
          >
            {paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            className="btn btn-small"
            onClick={() => setReps((v) => Math.min(target, v + 1))}
            aria-label="Зачесть повтор"
          >
            ▢
          </button>
          <button
            type="button"
            className="btn btn-small"
            onClick={() => navigate(`/patient/workouts/${workout.planned_id}`)}
          >
            Выйти
          </button>
        </div>
      </div>

      <p className="run-prompt">{prompt}</p>

      <div className="card run-progress-card">
        <h2>Прогресс тренировки</h2>
        <div className="progress">
          <div
            className="progress-fill tone-good"
            style={{
              width: `${totalTarget > 0 ? Math.min(100, Math.round((totalDone / totalTarget) * 100)) : 0}%`,
            }}
          />
        </div>
        <span className="run-progress-text">
          Упражнение {exerciseIndex + 1} из {exercises.length} · {reps} из{' '}
          {target} повторов
        </span>
      </div>

      {saveError && <ErrorBox message={saveError} />}

      <div className="actions-row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={finish}
          disabled={saving}
        >
          {saving ? 'Сохраняем…' : 'Завершить тренировку'}
        </button>
      </div>

      {showInfo && (
        <ExerciseInfoModal
          exerciseId={current.exercise_id}
          onClose={() => setShowInfo(false)}
        />
      )}
    </section>
  );
}

/** Схематичный «скелет» вместо видео с pose estimation. */
function SkeletonPreview() {
  return (
    <svg viewBox="0 0 300 360" aria-hidden="true">
      <g stroke="#4ad2c3" strokeWidth="4" strokeLinecap="round" fill="none">
        <circle cx="150" cy="70" r="22" stroke="#4ad2c3" />
        <line x1="150" y1="92" x2="150" y2="180" />
        <line x1="150" y1="120" x2="104" y2="158" />
        <line x1="150" y1="120" x2="196" y2="158" />
        <line x1="150" y1="180" x2="118" y2="256" />
        <line x1="150" y1="180" x2="182" y2="256" />
        <line x1="118" y1="256" x2="112" y2="320" />
        <line x1="182" y1="256" x2="188" y2="320" />
      </g>
      <g fill="#4ad2c3">
        <circle cx="150" cy="70" r="4" />
        <circle cx="150" cy="180" r="4" />
        <circle cx="118" cy="256" r="4" />
        <circle cx="182" cy="256" r="4" />
      </g>
    </svg>
  );
}
