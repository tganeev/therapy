import type {
  RehabDifficulty,
  RehabExerciseSettings,
  RehabProgramSettings,
  RehabThresholds,
} from './types';

export const PROGRAM_TITLE = 'Реабилитация после инсульта';
export const PROGRAM_DESCRIPTION =
  '120-дневная программа восстановления мелкой моторики рук. Каждый день включает утренний и вечерний комплексы из 6 упражнений.';

export const DIFFICULTY_LABELS: Record<RehabDifficulty, string> = {
  EASY: 'Лёгкий',
  MEDIUM: 'Средний',
  HARD: 'Сложный',
};

export const DEFAULT_THRESHOLDS: RehabThresholds = {
  gesture_stable_ms: 300,
  extension_ratio: 1.2,
  fan_open_ratio: 1.7,
  fan_close_ratio: 1.52,
  claw_fist_ratio: 0.9,
  claw_straight_ratio: 1.8,
  thumb_touch_distance: 0.05,
  piano_touch_distance: 0.025,
  wall_stable_frames: 6,
  wall_lift_delta: 0.04,
  wall_thumb_delta: 0.1,
  wall_release_delta: 0.02,
  wall_thumb_release_delta: 0.05,
  wall_down_delta: 0.05,
};

const EASY_THRESHOLDS: RehabThresholds = {
  gesture_stable_ms: 180,
  extension_ratio: 1.1,
  fan_open_ratio: 1.55,
  fan_close_ratio: 1.62,
  claw_fist_ratio: 1.0,
  claw_straight_ratio: 1.6,
  thumb_touch_distance: 0.07,
  piano_touch_distance: 0.035,
  wall_stable_frames: 4,
  wall_lift_delta: 0.03,
  wall_thumb_delta: 0.075,
  wall_release_delta: 0.015,
  wall_thumb_release_delta: 0.035,
  wall_down_delta: 0.07,
};

const HARD_THRESHOLDS: RehabThresholds = {
  gesture_stable_ms: 450,
  extension_ratio: 1.35,
  fan_open_ratio: 1.85,
  fan_close_ratio: 1.42,
  claw_fist_ratio: 0.8,
  claw_straight_ratio: 2.0,
  thumb_touch_distance: 0.035,
  piano_touch_distance: 0.018,
  wall_stable_frames: 9,
  wall_lift_delta: 0.055,
  wall_thumb_delta: 0.13,
  wall_release_delta: 0.03,
  wall_thumb_release_delta: 0.065,
  wall_down_delta: 0.035,
};

export const THRESHOLDS_BY_DIFFICULTY: Record<RehabDifficulty, RehabThresholds> = {
  EASY: EASY_THRESHOLDS,
  MEDIUM: DEFAULT_THRESHOLDS,
  HARD: HARD_THRESHOLDS,
};

export interface ThresholdField {
  key: keyof RehabThresholds;
  label: string;
  min: number;
  max: number;
  step: number;
  integer?: boolean;
}

export const THRESHOLD_FIELDS: ThresholdField[] = [
  { key: 'gesture_stable_ms', label: 'Удержание жеста, мс', min: 50, max: 2000, step: 50, integer: true },
  { key: 'extension_ratio', label: 'Кулак — выпрямление', min: 0.1, max: 10, step: 0.05 },
  { key: 'fan_open_ratio', label: 'Веер — разведение', min: 0.1, max: 10, step: 0.05 },
  { key: 'fan_close_ratio', label: 'Веер — сведение', min: 0.1, max: 10, step: 0.05 },
  { key: 'claw_fist_ratio', label: 'Когти — сжатие', min: 0.1, max: 10, step: 0.05 },
  { key: 'claw_straight_ratio', label: 'Когти — выпрямление', min: 0.1, max: 10, step: 0.05 },
  { key: 'thumb_touch_distance', label: 'Подушечки — касание', min: 0, max: 1, step: 0.005 },
  { key: 'piano_touch_distance', label: 'Пианино — касание', min: 0, max: 1, step: 0.005 },
  { key: 'wall_stable_frames', label: 'Кадры для стены', min: 1, max: 30, step: 1, integer: true },
  { key: 'wall_lift_delta', label: 'Стена — подъём пальца', min: 0, max: 1, step: 0.005 },
  { key: 'wall_thumb_delta', label: 'Стена — подъём большого', min: 0, max: 1, step: 0.005 },
  { key: 'wall_release_delta', label: 'Стена — отпускание', min: 0, max: 1, step: 0.005 },
  { key: 'wall_thumb_release_delta', label: 'Стена — отпускание большого', min: 0, max: 1, step: 0.005 },
  { key: 'wall_down_delta', label: 'Стена — другие пальцы', min: 0, max: 1, step: 0.005 },
];

const EXERCISES: Array<[string, string]> = [
  ['ex1', 'Сжатие кулака'],
  ['ex2', 'Веер'],
  ['ex3', 'Когти'],
  ['ex4', 'Подушечки'],
  ['ex5', 'Стена'],
  ['ex6', 'Пианино'],
];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function defaultSettings(): RehabProgramSettings {
  return {
    duration_days: 120,
    exercises: EXERCISES.map(([exercise_id, name]) => ({
      exercise_id,
      name,
      sets: 2,
      reps: 5,
      rest_seconds: 10,
      difficulty: 'MEDIUM',
      use_custom_thresholds: false,
      custom_thresholds: clone(DEFAULT_THRESHOLDS),
    })),
  };
}

export function normalizeSettings(value: unknown): RehabProgramSettings {
  const defaults = defaultSettings();
  if (!value || typeof value !== 'object') return defaults;
  const raw = value as Partial<RehabProgramSettings>;
  const duration = Number(raw.duration_days);
  const exercises = Array.isArray(raw.exercises) ? raw.exercises : [];
  return {
    duration_days: Number.isFinite(duration) ? clamp(duration, 1, 365) : defaults.duration_days,
    exercises: defaults.exercises.map((defaultExercise, index) => {
      const candidate = (exercises[index] ?? {}) as Partial<RehabExerciseSettings>;
      const difficulty = candidate.difficulty;
      const validDifficulty: RehabDifficulty =
        difficulty === 'EASY' || difficulty === 'MEDIUM' || difficulty === 'HARD'
          ? difficulty
          : 'MEDIUM';
      const custom = candidate.custom_thresholds;
      return {
        ...defaultExercise,
        exercise_id: defaultExercise.exercise_id,
        name: defaultExercise.name,
        sets: clamp(Number(candidate.sets ?? defaultExercise.sets), 1, 20),
        reps: clamp(Number(candidate.reps ?? defaultExercise.reps), 1, 50),
        rest_seconds: clamp(Number(candidate.rest_seconds ?? defaultExercise.rest_seconds), 0, 300),
        difficulty: validDifficulty,
        use_custom_thresholds: Boolean(candidate.use_custom_thresholds),
        custom_thresholds: custom
          ? normalizeThresholds(custom)
          : clone(THRESHOLDS_BY_DIFFICULTY[validDifficulty]),
      };
    }),
  };
}

function normalizeThresholds(value: RehabThresholds): RehabThresholds {
  const result = clone(DEFAULT_THRESHOLDS);
  for (const field of THRESHOLD_FIELDS) {
    const raw = Number(value[field.key]);
    if (Number.isFinite(raw)) {
      result[field.key] = clamp(raw, field.min, field.max);
    }
  }
  return result;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function effectiveThresholds(exercise: RehabExerciseSettings): RehabThresholds {
  if (exercise.use_custom_thresholds) return exercise.custom_thresholds;
  return THRESHOLDS_BY_DIFFICULTY[exercise.difficulty];
}

export function repsPerComplex(settings: RehabProgramSettings): number {
  return settings.exercises.reduce((sum, exercise) => sum + exercise.sets * exercise.reps, 0);
}

export function complexesTotal(settings: RehabProgramSettings): number {
  return settings.duration_days * 2;
}

export function exercisesTotal(settings: RehabProgramSettings): number {
  return complexesTotal(settings) * settings.exercises.length;
}

export const DEFAULT_REPS_PER_COMPLEX = repsPerComplex(defaultSettings());
