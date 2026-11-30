import type {
  RehabDifficulty,
  RehabExerciseSettings,
  RehabProgramSettings,
  RehabThresholds,
  Slot,
} from './types';

export const PROGRAM_TITLE = 'Реабилитация после инсульта';
export const PROGRAM_DESCRIPTION =
  '120-дневная программа восстановления мелкой моторики рук. Утренний, дневной и вечерний комплексы можно настраивать отдельно.';

export const SLOTS: Array<{ key: Slot; title: string; short: string; time: string }> = [
  { key: 'morning', title: 'Утро', short: 'У', time: '08:00' },
  { key: 'day', title: 'День', short: 'Д', time: '13:00' },
  { key: 'evening', title: 'Вечер', short: 'В', time: '19:00' },
];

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
}

export const THRESHOLD_FIELDS: ThresholdField[] = [
  { key: 'gesture_stable_ms', label: 'Удержание жеста, мс', min: 50, max: 2000, step: 50 },
  { key: 'extension_ratio', label: 'Кулак — выпрямление', min: 0.1, max: 10, step: 0.05 },
  { key: 'fan_open_ratio', label: 'Веер — разведение', min: 0.1, max: 10, step: 0.05 },
  { key: 'fan_close_ratio', label: 'Веер — сведение', min: 0.1, max: 10, step: 0.05 },
  { key: 'claw_fist_ratio', label: 'Когти — сжатие', min: 0.1, max: 10, step: 0.05 },
  { key: 'claw_straight_ratio', label: 'Когти — выпрямление', min: 0.1, max: 10, step: 0.05 },
  { key: 'thumb_touch_distance', label: 'Подушечки — касание', min: 0, max: 1, step: 0.005 },
  { key: 'piano_touch_distance', label: 'Пианино — касание', min: 0, max: 1, step: 0.005 },
  { key: 'wall_stable_frames', label: 'Кадры для стены', min: 1, max: 30, step: 1 },
  { key: 'wall_lift_delta', label: 'Стена — подъём пальца', min: 0, max: 1, step: 0.005 },
  { key: 'wall_thumb_delta', label: 'Стена — подъём большого', min: 0, max: 1, step: 0.005 },
  { key: 'wall_release_delta', label: 'Стена — отпускание', min: 0, max: 1, step: 0.005 },
  { key: 'wall_thumb_release_delta', label: 'Стена — отпускание большого', min: 0, max: 1, step: 0.005 },
  { key: 'wall_down_delta', label: 'Стена — другие пальцы', min: 0, max: 1, step: 0.005 },
];

export const MEASUREMENT_EXERCISE_ID = 'ex7';

export const EXERCISE_OPTIONS: Array<{ id: string; name: string }> = [
  { id: 'ex1', name: 'Сжатие кулака' },
  { id: 'ex2', name: 'Веер' },
  { id: 'ex3', name: 'Когти' },
  { id: 'ex4', name: 'Подушечки' },
  { id: 'ex5', name: 'Стена' },
  { id: 'ex6', name: 'Пианино' },
  { id: MEASUREMENT_EXERCISE_ID, name: 'Замер давления и пульса' },
];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function withMeasurementLast<T extends { exercise_id: string }>(exercises: T[]): T[] {
  const measurement = exercises.filter((item) => item.exercise_id === MEASUREMENT_EXERCISE_ID);
  return [
    ...exercises.filter((item) => item.exercise_id !== MEASUREMENT_EXERCISE_ID),
    ...measurement,
  ];
}

export function defaultExercise(id: string): RehabExerciseSettings | undefined {
  const option = EXERCISE_OPTIONS.find((item) => item.id === id);
  if (!option) return undefined;
  const isMeasurement = id === MEASUREMENT_EXERCISE_ID;
  return {
    exercise_id: id,
    name: option.name,
    sets: isMeasurement ? 1 : 2,
    reps: isMeasurement ? 1 : 5,
    rest_seconds: isMeasurement ? 0 : 10,
    difficulty: 'MEDIUM',
    use_custom_thresholds: false,
    custom_thresholds: clone(DEFAULT_THRESHOLDS),
  };
}

function defaultExercises(): RehabExerciseSettings[] {
  return EXERCISE_OPTIONS.map(({ id }) => defaultExercise(id)!);
}

export function defaultSettings(): RehabProgramSettings {
  return {
    duration_days: 120,
    complexes: Object.fromEntries(
      SLOTS.map(({ key }) => [key, { enabled: true, exercises: defaultExercises() }]),
    ) as Record<Slot, { enabled: boolean; exercises: RehabExerciseSettings[] }>,
  };
}

function normalizeThresholds(value: unknown): RehabThresholds {
  const result = clone(DEFAULT_THRESHOLDS);
  if (!value || typeof value !== 'object') return result;
  for (const field of THRESHOLD_FIELDS) {
    const raw = Number((value as Record<string, unknown>)[field.key]);
    if (Number.isFinite(raw)) result[field.key] = clamp(raw, field.min, field.max);
  }
  return result;
}

function normalizeExercises(value: unknown): RehabExerciseSettings[] {
  if (!Array.isArray(value)) return [];
  const defaults = defaultExercises();
  const seen = new Set<string>();
  const result: RehabExerciseSettings[] = [];
  for (const candidate of value as Array<Partial<RehabExerciseSettings>>) {
    if (!candidate || typeof candidate !== 'object') continue;
    const base = defaults.find((item) => item.exercise_id === candidate.exercise_id);
    if (!base || seen.has(base.exercise_id)) continue;
    seen.add(base.exercise_id);
    const difficulty =
      candidate.difficulty === 'EASY' || candidate.difficulty === 'HARD'
        ? candidate.difficulty
        : 'MEDIUM';
    result.push({
      ...base,
      sets: clamp(Number(candidate.sets ?? base.sets), 1, 20),
      reps: clamp(Number(candidate.reps ?? base.reps), 1, 50),
      rest_seconds: clamp(Number(candidate.rest_seconds ?? base.rest_seconds), 0, 300),
      difficulty,
      use_custom_thresholds: Boolean(candidate.use_custom_thresholds),
      custom_thresholds: candidate.use_custom_thresholds
        ? normalizeThresholds(candidate.custom_thresholds)
        : clone(THRESHOLDS_BY_DIFFICULTY[difficulty]),
    });
  }
  return withMeasurementLast(result);
}

export function normalizeSettings(value: unknown): RehabProgramSettings {
  const defaults = defaultSettings();
  if (!value || typeof value !== 'object') return defaults;
  const raw = value as Partial<RehabProgramSettings> & {
    complexes?: Partial<Record<Slot, { enabled?: boolean; exercises?: unknown }>>;
  };
  const duration = Number(raw.duration_days);
  const legacy = Array.isArray(raw.exercises) ? raw.exercises : null;
  const complexes = {} as Record<Slot, { enabled: boolean; exercises: RehabExerciseSettings[] }>;
  for (const { key } of SLOTS) {
    const candidate = raw.complexes?.[key];
    const enabled = candidate?.enabled === undefined ? true : Boolean(candidate.enabled);
    const exercises = normalizeExercises(candidate?.exercises ?? legacy);
    complexes[key] = {
      enabled,
      exercises: enabled && exercises.length === 0 ? defaultExercises() : exercises,
    };
  }
  if (!SLOTS.some(({ key }) => complexes[key].enabled)) complexes.morning.enabled = true;
  return {
    duration_days: Number.isFinite(duration) ? clamp(duration, 1, 365) : defaults.duration_days,
    complexes,
  };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function effectiveThresholds(exercise: RehabExerciseSettings): RehabThresholds {
  return exercise.use_custom_thresholds
    ? exercise.custom_thresholds
    : THRESHOLDS_BY_DIFFICULTY[exercise.difficulty];
}

export function enabledSlots(settings: RehabProgramSettings): Slot[] {
  return SLOTS.filter(({ key }) => settings.complexes[key].enabled).map(({ key }) => key);
}

export function repsForComplex(settings: RehabProgramSettings, slot: Slot): number {
  return settings.complexes[slot].exercises.reduce(
    (sum, exercise) => sum + exercise.sets * exercise.reps,
    0,
  );
}

export function repsPerComplex(settings: RehabProgramSettings, slot?: Slot): number {
  return repsForComplex(settings, slot ?? enabledSlots(settings)[0] ?? 'morning');
}

export function complexesTotal(settings: RehabProgramSettings): number {
  return settings.duration_days * enabledSlots(settings).length;
}

export function exercisesTotal(settings: RehabProgramSettings): number {
  return (
    settings.duration_days *
    enabledSlots(settings).reduce((sum, slot) => sum + settings.complexes[slot].exercises.length, 0)
  );
}

export function completionPercent(done: number | null, plan: number | null): number | null {
  if (done === null || done === undefined || !plan) return null;
  return Math.min(1, done / plan);
}

export const DEFAULT_REPS_PER_COMPLEX = repsForComplex(defaultSettings(), 'morning');
