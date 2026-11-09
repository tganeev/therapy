/**
 * Форма выполнения тренировки с камерой (форма 13).
 *
 * Первая итерация: камера, скелет, счётчик повторов на полном движке,
 * несколько упражнений с экраном «Далее», общая сводка без сохранения.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { WorkoutView } from '../../api/types';
import {
  analyzeFrameHints,
  distanceLabel,
  lightingLabel,
  type FrameHints,
} from '../../camera/frameHints';
import {
  PoseCamera,
  type CameraAspect,
  type CameraFrame,
  type CameraStatus,
} from '../../camera/poseCamera';
import {
  MovementEngine,
  PIPELINE,
  getExerciseConfig,
  type ExerciseConfig,
  type Landmarks,
} from '../../engine';
import { formatDuration } from '../../lib/format';
import { ExerciseInfoModal } from '../ExerciseInfoModal';
import { ErrorBox } from '../ui';

type Phase =
  | 'idle'
  | 'starting'
  | 'framing'
  | 'active'
  | 'paused'
  | 'summary'
  | 'error';

interface CameraRunStageProps {
  workout: WorkoutView;
  onExit: () => void;
  onFallback: () => void;
}

interface RunSummary {
  reps: number;
  target: number;
  elapsedMs: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

const VIEW_HINTS: Record<string, string> = {
  sagittal: 'Встаньте боком к камере — так лучше видно сгибание.',
  frontal: 'Встаньте лицом к камере, корпус и рабочая рука должны быть видны.',
  'diagonal-45': 'Встаньте под углом примерно 45° к камере.',
};

function viewHint(config: ExerciseConfig): string {
  const view = config.view?.recommended;
  if (!view) return 'Встаньте так, чтобы камера видела всё тело.';
  return VIEW_HINTS[view] ?? 'Встаньте так, чтобы камера видела всё тело.';
}

function mapLandmarks(
  raw: CameraFrame['landmarks'],
  config: ExerciseConfig,
): Landmarks {
  const named: Landmarks = {};
  for (const [name, index] of Object.entries(config.landmarks)) {
    const landmark = raw[index];
    if (landmark) {
      named[name] = [
        landmark.x,
        landmark.y,
        landmark.z,
        landmark.visibility ?? 1,
      ];
    }
  }
  return named;
}

function trackingPrompt(config: ExerciseConfig): string {
  return (
    config.prompts.tracking_lost ??
    'Поза потеряна. Встаньте так, чтобы камера видела всё тело.'
  );
}

export function CameraRunStage({
  workout,
  onExit,
  onFallback,
}: CameraRunStageProps) {
  const exercises = workout.exercises;
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [reps, setReps] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [trackingLost, setTrackingLost] = useState(false);
  const [framingReady, setFramingReady] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [aspect, setAspect] = useState<CameraAspect>('16:9');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [hints, setHints] = useState<FrameHints | null>(null);

  const [repsDone, setRepsDone] = useState<number[]>([]);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [showInfo, setShowInfo] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef<PoseCamera | null>(null);
  const engineRef = useRef<MovementEngine | null>(null);

  const phaseRef = useRef<Phase>('idle');
  const configRef = useRef<ExerciseConfig>(
    getExerciseConfig(exercises[0]?.exercise_id ?? 'squat'),
  );
  const frameSizeRef = useRef({ width: 0, height: 0 });
  const clockRef = useRef<{ base: number; startedAt: number | null }>({
    base: 0,
    startedAt: null,
  });
  const repsRef = useRef(0);
  const promptRef = useRef<string | null>(null);
  const lostRef = useRef(false);
  const framingCountRef = useRef(0);
  const framingReadyRef = useRef(false);
  const frameReadyRef = useRef(false);
  const repsDoneRef = useRef<number[]>([]);
  const totalElapsedRef = useRef(0);
  const zoomRef = useRef(1);
  const aspectRef = useRef<CameraAspect>('16:9');
  const panRef = useRef({ x: 0, y: 0 });
  const voiceEnabledRef = useRef(true);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const lastHintsAtRef = useRef(0);
  const pendingHintRef = useRef<{ key: string; since: number } | null>(null);
  const spokenRef = useRef(new Map<string, number>());
  const lastSpeechAtRef = useRef(0);
  const dragRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);

  const current = exercises[exerciseIndex];

  useEffect(() => {
    if (!current) return;
    configRef.current = getExerciseConfig(current.exercise_id);
  }, [current]);

  const changePhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const engineNow = useCallback((wallMs: number) => {
    const clock = clockRef.current;
    if (clock.startedAt === null) return clock.base;
    return clock.base + Math.max(0, wallMs - clock.startedAt);
  }, []);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
    if (!voiceEnabled) window.speechSynthesis?.cancel();
  }, [voiceEnabled]);

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const load = () => {
      voiceRef.current =
        synth.getVoices().find((voice) => voice.lang.toLowerCase().startsWith('ru')) ??
        null;
    };
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => {
      synth.removeEventListener?.('voiceschanged', load);
      synth.cancel();
    };
  }, []);

  const speak = useCallback(
    (text: string, key: string, cooldownMs = 8000) => {
      if (!voiceEnabledRef.current) return;
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
      const now = Date.now();
      const last = spokenRef.current.get(key) ?? 0;
      if (now - last < cooldownMs) return;
      if (now - lastSpeechAtRef.current < 2000) return;
      try {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'ru-RU';
        utterance.rate = 1;
        if (voiceRef.current) utterance.voice = voiceRef.current;
        synth.cancel();
        synth.speak(utterance);
        spokenRef.current.set(key, now);
        lastSpeechAtRef.current = now;
      } catch {
        // Синтез речи не критичен для тренировки.
      }
    },
    [],
  );

  const applyView = useCallback(
    (nextZoom: number, nextPan: { x: number; y: number }) => {
      cameraRef.current?.setView({
        zoom: nextZoom,
        panX: nextPan.x,
        panY: nextPan.y,
      });
    },
    [],
  );

  const setZoomValue = useCallback(
    (value: number) => {
      const nextZoom = clamp(value, 0.6, 2.5);
      const nextPan =
        nextZoom <= 1 ? { x: 0, y: 0 } : panRef.current;
      zoomRef.current = nextZoom;
      panRef.current = nextPan;
      setZoom(nextZoom);
      applyView(nextZoom, nextPan);
    },
    [applyView],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (zoomRef.current <= 1) return;
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      panX: panRef.current.x,
      panY: panRef.current.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const width = event.currentTarget.clientWidth || 1;
    const height = event.currentTarget.clientHeight || 1;
    const dx = (event.clientX - drag.x) / width;
    const dy = (event.clientY - drag.y) / height;
    const nextPan = {
      x: clamp(drag.panX - dx * 2, -1, 1),
      y: clamp(drag.panY + dy * 2, -1, 1),
    };
    panRef.current = nextPan;
    applyView(zoomRef.current, nextPan);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleFrame = useCallback(
    (frame: CameraFrame) => {
      frameSizeRef.current = { width: frame.width, height: frame.height };
      if (!frameReadyRef.current) {
        frameReadyRef.current = true;
        setFrameReady(true);
      }

      const config = configRef.current;
      if (!config) return;
      const named = mapLandmarks(frame.landmarks, config);

      const now = performance.now();
      if (now - lastHintsAtRef.current >= 250) {
        lastHintsAtRef.current = now;
        const nextHints = analyzeFrameHints(
          named,
          frame.landmarks,
          config,
          frame.luma,
          zoomRef.current,
        );
        setHints(nextHints);

        const phaseNow = phaseRef.current;
        if (phaseNow === 'framing' || phaseNow === 'active') {
          const pending = pendingHintRef.current;
          if (!pending || pending.key !== nextHints.primary.key) {
            pendingHintRef.current = {
              key: nextHints.primary.key,
              since: now,
            };
          } else if (now - pending.since >= 1200) {
            const cooldown = nextHints.primary.key.startsWith('missing')
              ? 15000
              : nextHints.primary.key === 'good'
                ? 20000
                : 8000;
            const skipGood = phaseNow === 'active' && nextHints.primary.tone === 'good';
            if (!skipGood) {
              speak(nextHints.primary.text, nextHints.primary.key, cooldown);
            }
          }
        }
      }

      if (phaseRef.current === 'framing') {
        const visible = config.tracking.required_points.every((name) => {
          const point = named[name];
          return (
            point !== undefined && point[3] >= config.tracking.min_visibility
          );
        });
        framingCountRef.current = visible ? framingCountRef.current + 1 : 0;
        const ready = framingCountRef.current >= 8;
        if (ready !== framingReadyRef.current) {
          framingReadyRef.current = ready;
          setFramingReady(ready);
        }
      }

      if (phaseRef.current !== 'active') return;

      const engine = engineRef.current;
      if (!engine) return;

      const result = engine.processFrame({
        t_ms: engineNow(frame.tMs),
        landmarks: named,
      });

      if (result.rep_count !== repsRef.current) {
        repsRef.current = result.rep_count;
        setReps(result.rep_count);
      }

      const nextPrompt = result.prompt
        ? (config.prompts[result.prompt] ?? result.prompt)
        : null;
      if (nextPrompt !== promptRef.current) {
        promptRef.current = nextPrompt;
        setPrompt(nextPrompt);
        if (nextPrompt && result.prompt) {
          speak(nextPrompt, `prompt:${result.prompt}`, 9000);
        }
      }

      const lost = result.state === 'NOT_TRACKING';
      if (lost !== lostRef.current) {
        lostRef.current = lost;
        setTrackingLost(lost);
      }
    },
    [engineNow, speak],
  );

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const camera = new PoseCamera(video, canvas, {
      onStatus: (status) => {
        setCameraStatus(status);
        if (
          status === 'running' &&
          (phaseRef.current === 'starting' || phaseRef.current === 'framing')
        ) {
          changePhase('framing');
        }
      },
      onError: (message) => {
        setCameraError(message);
        changePhase('error');
      },
      onFrame: handleFrame,
    });
    cameraRef.current = camera;
    camera.setAspect(aspectRef.current);
    camera.setView({
      zoom: zoomRef.current,
      panX: panRef.current.x,
      panY: panRef.current.y,
    });

    return () => {
      camera.stop();
      cameraRef.current = null;
    };
  }, [changePhase, handleFrame]);

  useEffect(() => {
    if (phase !== 'active') return;
    const timer = window.setInterval(() => {
      setElapsedMs(engineNow(performance.now()));
    }, 250);
    return () => window.clearInterval(timer);
  }, [phase, engineNow]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const target = current?.planned_reps ?? 0;
  const totalTarget = useMemo(
    () => exercises.reduce((acc, exercise) => acc + exercise.planned_reps, 0),
    [exercises],
  );
  const totalDone = useMemo(
    () => repsDone.reduce((acc, value) => acc + value, 0) + reps,
    [repsDone, reps],
  );

  const startCamera = async () => {
    setCameraError(null);
    framingCountRef.current = 0;
    framingReadyRef.current = false;
    setFramingReady(false);
    const camera = cameraRef.current;
    if (!camera) {
      setCameraError('Камера ещё не готова. Обновите страницу и попробуйте снова.');
      changePhase('error');
      return;
    }
    setHints(null);
    pendingHintRef.current = null;
    lastHintsAtRef.current = 0;
    spokenRef.current.clear();
    changePhase('starting');
    await camera.start();
  };

  const startExercise = () => {
    const config = configRef.current;
    const { width, height } = frameSizeRef.current;
    if (!config || width === 0 || height === 0) return;

    engineRef.current = new MovementEngine(config, PIPELINE, {
      width,
      height,
      view: config.view?.recommended,
    });
    clockRef.current = { base: 0, startedAt: performance.now() };
    repsRef.current = 0;
    setReps(0);
    promptRef.current = null;
    setPrompt(null);
    lostRef.current = false;
    setTrackingLost(false);
    setElapsedMs(0);
    changePhase('active');
  };

  const pause = () => {
    if (phaseRef.current !== 'active') return;
    const clock = clockRef.current;
    clock.base = engineNow(performance.now());
    clock.startedAt = null;
    setElapsedMs(clock.base);
    cameraRef.current?.pause();
    changePhase('paused');
  };

  const resume = () => {
    if (phaseRef.current !== 'paused') return;
    clockRef.current.startedAt = performance.now();
    cameraRef.current?.resume();
    changePhase('active');
  };

  const finish = (final: boolean) => {
    const nextReps = [...repsDoneRef.current, repsRef.current];
    const nextElapsed = totalElapsedRef.current + engineNow(performance.now());
    repsDoneRef.current = nextReps;
    totalElapsedRef.current = nextElapsed;
    setRepsDone(nextReps);

    engineRef.current = null;
    repsRef.current = 0;
    setReps(0);
    promptRef.current = null;
    setPrompt(null);
    lostRef.current = false;
    setTrackingLost(false);

    if (final || exerciseIndex + 1 >= exercises.length) {
      setSummary({
        reps: nextReps.reduce((acc, value) => acc + value, 0),
        target: totalTarget,
        elapsedMs: nextElapsed,
      });
      cameraRef.current?.stop();
      changePhase('summary');
      return;
    }

    const nextIndex = exerciseIndex + 1;
    const nextExercise = exercises[nextIndex];
    if (nextExercise) {
      configRef.current = getExerciseConfig(nextExercise.exercise_id);
    }
    setExerciseIndex(nextIndex);
    clockRef.current = { base: 0, startedAt: null };
    setElapsedMs(0);
    framingCountRef.current = 0;
    framingReadyRef.current = false;
    setFramingReady(false);
    setHints(null);
    pendingHintRef.current = null;
    lastHintsAtRef.current = 0;
    spokenRef.current.clear();
    if (cameraRef.current?.currentStatus === 'paused') {
      cameraRef.current.resume();
    }
    changePhase('framing');
  };

  const finishWorkout = () => {
    if (summary) return;
    const done = repsDoneRef.current.reduce((acc, value) => acc + value, 0) + repsRef.current;
    if (done > 0 && !window.confirm('Завершить тренировку? Результат не сохранится.')) {
      return;
    }
    finish(true);
  };

  const nextExercise = () => {
    // Мягкая цель: переходим дальше по кнопке, даже если повторов больше плана.
    finish(false);
  };

  const exit = () => {
    const done = repsDoneRef.current.reduce((acc, value) => acc + value, 0) + repsRef.current;
    if (done > 0 && !window.confirm('Выйти? Прогресс не сохранится.')) return;
    cameraRef.current?.stop();
    onExit();
  };

  const handleInfo = () => setShowInfo(true);

  if (!current) {
    return (
      <section className="run-page">
        <ErrorBox message="В этой тренировке нет упражнений" />
      </section>
    );
  }

  if (phase === 'summary' && summary) {
    return (
      <section className="run-page">
        <div className="run-head">
          <div>
            <button type="button" className="back-link" onClick={onExit}>
              ← Мои тренировки
            </button>
            <h1>Тренировка завершена</h1>
          </div>
        </div>

        <div className="card run-summary">
          <div className="run-summary-grid">
            <div>
              <span className="run-summary-label">Повторы</span>
              <strong>
                {summary.reps} / {summary.target}
              </strong>
            </div>
            <div>
              <span className="run-summary-label">Время</span>
              <strong>{formatDuration(summary.elapsedMs)}</strong>
            </div>
            <div>
              <span className="run-summary-label">Упражнений</span>
              <strong>{exercises.length}</strong>
            </div>
          </div>
          <p className="run-summary-note">
            Результат не сохранён: сохранение сессии появится на следующем шаге.
          </p>
          <div className="actions-row">
            <button type="button" className="btn btn-primary" onClick={onExit}>
              К тренировке
            </button>
          </div>
        </div>
      </section>
    );
  }

  const isRunning = phase === 'active';
  const isPaused = phase === 'paused';
  const showFramingOverlay =
    phase === 'framing' || phase === 'starting' || phase === 'idle';
  const statusText =
    cameraStatus === 'requesting'
      ? 'Запрашиваем доступ к камере…'
      : cameraStatus === 'loading'
        ? 'Загружаем модель распознавания позы…'
        : null;

  return (
    <section className="run-page">
      <div className="run-head">
        <div>
          <button type="button" className="back-link" onClick={exit}>
            ← Мои тренировки
          </button>
          <h1>{configRef.current.title}</h1>
          <p className="page-sub">
            {exercises.length > 1
              ? `Упражнение ${exerciseIndex + 1} из ${exercises.length}`
              : 'Тренировка с камерой'}
          </p>
        </div>
        <div className="run-stats">
          <span>
            ⚡ {reps}/{target}
          </span>
          <span>⏱ {formatDuration(elapsedMs)}</span>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={handleInfo}
          >
            Техника выполнения
          </button>
        </div>
      </div>

      <div className={`run-video run-video--camera${isPaused ? ' is-paused' : ''}`}>
        <video
          ref={videoRef}
          className="run-camera-source"
          muted
          playsInline
          autoPlay
        />
        <canvas
          ref={canvasRef}
          className={
            'run-camera-canvas' + (zoom > 1 ? ' run-camera-canvas--zoomed' : '')
          }
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          title={zoom > 1 ? 'Перетащите кадр, чтобы сместить изображение' : undefined}
        />

        {showFramingOverlay && (
          <div
            className={
              'run-camera-overlay' +
              (phase === 'framing' ? ' run-camera-overlay--framing' : '')
            }
          >
            {phase === 'idle' && (
              <>
                <div className="run-camera-icon">📷</div>
                <h2>Камера выключена</h2>
                <p>
                  Включите камеру, чтобы система считала повторы. Видео
                  обрабатывается только в браузере и не отправляется на сервер.
                </p>
                <div className="run-camera-actions">
                  <button type="button" className="btn btn-primary" onClick={startCamera}>
                    Включить камеру
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={onFallback}>
                    Продолжить без камеры
                  </button>
                </div>
              </>
            )}

            {phase === 'starting' && (
              <>
                <div className="run-camera-spinner" aria-hidden />
                <h2>{statusText ?? 'Готовим камеру…'}</h2>
                <p>Подождите несколько секунд.</p>
              </>
            )}

            {phase === 'framing' && (
              <>
                <h2>{current ? `Упражнение ${exerciseIndex + 1}` : 'Приготовьтесь'}</h2>
                <p className="run-camera-view-hint">{viewHint(configRef.current)}</p>
                <p
                  className={
                    'run-camera-primary run-camera-primary--' +
                    (hints?.primary.tone ?? 'warn')
                  }
                >
                  {hints?.primary.text ??
                    (framingReady
                      ? 'Кадр проверен — можно начинать.'
                      : 'Ищем всё тело в кадре. Отойдите чуть дальше и включите свет.')}
                </p>
                <div className="run-camera-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={startExercise}
                    disabled={!frameReady}
                  >
                    Начать упражнение
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={onFallback}>
                    Без камеры
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {isPaused && (
          <div className="run-camera-overlay run-camera-overlay--soft">
            <h2>Пауза</h2>
            <p>Счётчик остановлен, камера остаётся включённой.</p>
            <div className="run-camera-actions">
              <button type="button" className="btn btn-primary" onClick={resume}>
                Продолжить
              </button>
            </div>
          </div>
        )}

        {phase === 'error' && (
          <div className="run-camera-overlay">
            <div className="run-camera-icon">⚠️</div>
            <h2>Камера недоступна</h2>
            <p>{cameraError ?? 'Не удалось запустить камеру.'}</p>
            <div className="run-camera-actions">
              <button type="button" className="btn btn-primary" onClick={startCamera}>
                Повторить
              </button>
              <button type="button" className="btn btn-ghost" onClick={onFallback}>
                Продолжить без камеры
              </button>
            </div>
          </div>
        )}

        {(isRunning || isPaused) && (
          <div className="run-controls">
            <button
              type="button"
              className="btn btn-small"
              onClick={isPaused ? resume : pause}
              aria-label={isPaused ? 'Продолжить' : 'Пауза'}
            >
              {isPaused ? '▶' : '⏸'}
            </button>
            <button type="button" className="btn btn-small" onClick={exit}>
              Выйти
            </button>
          </div>
        )}

        {isRunning && trackingLost && (
          <div className="run-camera-tracking">
            {trackingPrompt(configRef.current)}
          </div>
        )}

        {isRunning && !trackingLost && (
          <div className="run-camera-live">
            <span className="run-camera-dot" /> Камера
          </div>
        )}
      </div>

      {(phase === 'framing' || isRunning || isPaused) && (
        <div className="run-camera-toolbar">
          <div className="run-camera-zoom">
            <span className="run-camera-toolbar-label">Масштаб</span>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => setZoomValue(zoom - 0.1)}
              aria-label="Уменьшить масштаб"
            >
              −
            </button>
            <input
              type="range"
              min={0.6}
              max={2.5}
              step={0.05}
              value={zoom}
              onChange={(event) => setZoomValue(Number(event.target.value))}
              aria-label="Масштаб изображения"
            />
            <button
              type="button"
              className="btn btn-small"
              onClick={() => setZoomValue(zoom + 0.1)}
              aria-label="Увеличить масштаб"
            >
              +
            </button>
            <span className="run-camera-zoom-value">{zoom.toFixed(1)}×</span>
            {zoom !== 1 && (
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => setZoomValue(1)}
              >
                Сбросить
              </button>
            )}
            <label className="run-camera-aspect">
              <span className="run-camera-toolbar-label">Обзор</span>
              <select
                value={aspect}
                disabled={phase === 'active' || phase === 'paused'}
                onChange={(event) => {
                  const next = event.target.value as CameraAspect;
                  setAspect(next);
                  aspectRef.current = next;
                  void cameraRef.current?.setAspect(next);
                }}
                aria-label="Соотношение сторон кадра"
                title="Меняйте до начала упражнения: смена кадра пересчитывает геометрию"
              >
                <option value="16:9">16:9</option>
                <option value="4:3">4:3 больше вертикали</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => setVoiceEnabled((value) => !value)}
            aria-pressed={voiceEnabled}
          >
            {voiceEnabled ? '🔊 Голос вкл' : '🔇 Голос выкл'}
          </button>
        </div>
      )}

      {hints && (phase === 'framing' || isRunning || isPaused) && (
        <div className="run-frame-hints">
          <span
            className={
              'run-hint ' +
              (hints.lighting === 'ok' ? 'run-hint--good' : 'run-hint--warn')
            }
          >
            💡 Свет: {lightingLabel(hints.lighting)}
          </span>
          <span
            className={
              'run-hint ' +
              (hints.fullyInFrame ? 'run-hint--good' : 'run-hint--bad')
            }
          >
            🧍 {hints.fullyInFrame ? 'В кадре полностью' : 'Не полностью в кадре'}
          </span>
          <span
            className={
              'run-hint ' +
              (hints.distance === 'good'
                ? 'run-hint--good'
                : hints.distance === 'unknown'
                  ? ''
                  : 'run-hint--warn')
            }
          >
            📏 Дистанция: {distanceLabel(hints.distance)}
          </span>
        </div>
      )}

      {phase === 'framing' && (
        <p className="run-camera-help">
          Не помещаетесь? Поставьте 1.0×, включите «4:3» и наклоните камеру.
          Масштаб меньше 1.0 добавляет поля, но не возвращает части тела,
          которые не попали в объектив. Если тесно — поможет широкоугольная
          камера, телефон с ультрашироким объективом или зеркало перед вами.
        </p>
      )}

      <p className="run-prompt">
        {trackingLost
          ? trackingPrompt(configRef.current)
          : (prompt ?? 'Выполняйте упражнение в спокойном темпе')}
      </p>

      <div className="card run-progress-card">
        <h2>Прогресс тренировки</h2>
        <div className="progress">
          <div
            className="progress-fill tone-good"
            style={{
              width: `${
                totalTarget > 0
                  ? Math.min(100, Math.round((totalDone / totalTarget) * 100))
                  : 0
              }%`,
            }}
          />
        </div>
        <span className="run-progress-text">
          Упражнение {exerciseIndex + 1} из {exercises.length} · {reps} из{' '}
          {target} повторов
          {reps >= target && target > 0 ? ' · цель достигнута' : ''}
        </span>
      </div>

      <div className="actions-row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={reps >= target && target > 0 ? nextExercise : finishWorkout}
        >
          {exerciseIndex + 1 >= exercises.length
            ? 'Завершить тренировку'
            : reps >= target && target > 0
              ? 'Следующее упражнение'
              : 'Завершить тренировку'}
        </button>
        {isPaused && (
          <button type="button" className="btn btn-ghost" onClick={resume}>
            Продолжить
          </button>
        )}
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
