/**
 * Типы movement-engine: TS-порт `tools/reference_engine.py` и
 * `docs/algo-spec.md`. Движок не зависит от DOM, React и MediaPipe.
 */

/** Точка MediaPipe: [x, y, z, visibility], x/y нормированы, y растёт вниз. */
export type Landmark = [number, number, number, number];

export type Landmarks = Record<string, Landmark>;

/** Кадр для движка: timestamp и именованные точки (только нужные упражнению). */
export interface PoseFrame {
  t_ms: number;
  landmarks: Landmarks;
}

/** Параметры сессии: размеры кадра и ракурс. */
export interface SessionMeta {
  width: number;
  height: number;
  view?: string;
}

export type CompareOp = '<' | '<=' | '>' | '>=';

export type FeatureKind =
  | 'angle'
  | 'tilt_from_vertical'
  | 'point_line_offset'
  | 'mean_visible';

export interface FeatureConfig {
  id: string;
  kind: FeatureKind;
  /** Для angle/tilt_from_vertical: [a, b, c] или [p1, p2]. */
  points?: string[];
  /** Для point_line_offset. */
  point?: string;
  line?: [string, string];
  /** Для mean_visible: id вложенных признаков. */
  of?: string[];
  min_visibility?: number;
}

export interface VirtualPointConfig {
  kind: 'midpoint';
  of: [string, string];
}

export interface Condition {
  feature: string;
  op: CompareOp;
  value: number;
  /** Сравнивать модуль значения (для point_line_offset). */
  abs?: boolean;
  /** Условие должно держаться N кадров подряд. */
  for_frames?: number;
  /** Условие должно держаться N миллисекунд (правила техники). */
  for_ms?: number;
}

export type FsmAction = 'start_rep' | 'complete_rep';

export interface TransitionConfig {
  from: string;
  to: string;
  when: Condition;
  actions?: FsmAction[];
}

export interface TimeoutConfig {
  state: string;
  max_ms: number;
  to: string;
}

export interface FsmConfig {
  initial: string;
  transitions: TransitionConfig[];
  timeouts?: TimeoutConfig[];
}

export interface RepQualityConfig {
  correct_when: {
    metric: 'rep_min' | 'rep_max';
    feature: string;
    op: CompareOp;
    value: number;
  };
  on_incorrect: { prompt: string };
}

export interface TechniqueRuleConfig {
  id: string;
  severity: 'warning';
  when: Condition;
  prompt: string;
  cooldown_ms: number;
  /** Правило активно только в этих ракурсах. */
  views?: string[];
  requires_points_visible?: string[];
}

export interface TrackingConfig {
  required_points: string[];
  min_visibility: number;
  lost_after_ms: number;
  recover_after_ms: number;
}

export interface ExerciseConfig {
  format_version: number;
  id: string;
  title: string;
  version: string;
  view?: { recommended: string; alternatives?: string[] };
  landmarks: Record<string, number>;
  virtual_points?: Record<string, VirtualPointConfig>;
  features: FeatureConfig[];
  tracking: TrackingConfig;
  fsm: FsmConfig;
  rep_quality?: RepQualityConfig;
  technique_rules?: TechniqueRuleConfig[];
  prompts: Record<string, string>;
}

export interface FilterConfig {
  min_cutoff_hz: number;
  beta: number;
  derivative_cutoff_hz: number;
  reset_after_lost_ms: number;
}

export interface PipelineConfig {
  filter: FilterConfig;
}

export interface RepCompletedEvent {
  type: 'rep_completed';
  rep: number;
  t_start_ms: number;
  t_end_ms: number;
  correct: boolean;
  metrics: Record<string, number>;
  errors: string[];
}

export interface TechniqueEvent {
  type: 'technique_event';
  rule: string;
  prompt_key: string;
  severity: 'warning';
  t_ms: number;
}

export interface TrackingLostEvent {
  type: 'tracking_lost';
  t_ms: number;
}

export interface TrackingRecoveredEvent {
  type: 'tracking_recovered';
  t_ms: number;
}

export interface FsmResetEvent {
  type: 'fsm_reset';
  reason: 'timeout';
  from_state: string;
  t_ms: number;
}

export type EngineEvent =
  | RepCompletedEvent
  | TechniqueEvent
  | TrackingLostEvent
  | TrackingRecoveredEvent
  | FsmResetEvent;

/** Результат обработки одного кадра. */
export interface FrameResult {
  t_ms: number;
  state: string;
  rep_count: number;
  features: Record<string, number | null>;
  /** Ключ подсказки из `exercise.prompts` или null. */
  prompt: string | null;
}

/** Итоги сессии в терминах движка (адаптер маппит в `SessionSummary`). */
export interface EngineSummary {
  exercise_id: string;
  reps: number;
  correct_reps: number;
  correct_ratio: number | null;
  /** Ключ вида `knee_angle_min` → значение на каждый повтор. */
  rom: Record<string, number[]>;
  /** prompt_key → число срабатываний. */
  technique_counts: Record<string, number>;
  tracking_lost_count: number;
  tracked_ratio: number | null;
  duration_ms: number;
}

/** Описание фикстуры для тестов паритета. */
export interface FixtureExpected {
  rep_count?: number;
  reps_correct?: boolean[];
  tracking_lost_count?: number;
  technique_events?: Record<string, [number, number]>;
  metrics?: Record<string, number[]>;
  metrics_tolerance?: number;
}

export interface Fixture {
  exercise: string;
  format_version: number;
  width: number;
  height: number;
  fps: number;
  view: string;
  frames: PoseFrame[];
  expected: FixtureExpected;
}
