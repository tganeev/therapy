/**
 * MovementEngine — TS-порт `tools/reference_engine.py`.
 *
 * Порядок обработки кадра фиксирован (`docs/algo-spec.md` §6):
 *   1) качество трекинга; 2) фильтрация; 3) признаки;
 *   4) агрегаты репа; 5) FSM; 6) правила техники.
 */

import { angleDeg, pointLineOffset, tiltFromVerticalDeg, type Point } from './geometry';
import { PoseFilter } from './oneEuro';
import type {
  CompareOp,
  Condition,
  EngineEvent,
  EngineSummary,
  ExerciseConfig,
  FeatureConfig,
  FilterConfig,
  FrameResult,
  Landmark,
  Landmarks,
  PipelineConfig,
  PoseFrame,
  RepCompletedEvent,
  SessionMeta,
  TechniqueRuleConfig,
  TransitionConfig,
} from './types';

interface RepAggregate {
  min: number;
  max: number;
}

function compare(value: number, op: CompareOp, threshold: number): boolean {
  switch (op) {
    case '<':
      return value < threshold;
    case '<=':
      return value <= threshold;
    case '>':
      return value > threshold;
    case '>=':
      return value >= threshold;
    default:
      throw new Error(`Неизвестная операция сравнения: ${String(op)}`);
  }
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export class MovementEngine {
  readonly exercise: ExerciseConfig;

  private readonly filterCfg: FilterConfig;
  private readonly width: number;
  private readonly height: number;
  private readonly view: string | undefined;
  private readonly poseFilter: PoseFilter;

  private readonly requiredPoints: string[];
  private readonly minVisibility: number;
  private readonly lostAfterMs: number;
  private readonly recoverAfterMs: number;

  private readonly transitions: TransitionConfig[];
  private readonly timeouts: NonNullable<ExerciseConfig['fsm']['timeouts']>;

  private state: string;
  private stateEnteredMs: number | null = null;
  private forFrames: number[];

  private repActive = false;
  private repT0Ms = 0;
  private repAgg: Record<string, RepAggregate> = {};
  private repCount = 0;

  private readonly rules: TechniqueRuleConfig[];
  private readonly ruleSince: (number | null)[];
  private readonly promptFiredMs = new Map<string, number>();

  private lost = false;
  private degradedSinceMs: number | null = null;
  private recoverSinceMs: number | null = null;
  private lostSinceMs: number | null = null;
  private filtersResetDone = false;

  readonly events: EngineEvent[] = [];
  private framesTotal = 0;
  private framesGood = 0;
  private tLastMs: number | null = null;

  constructor(exercise: ExerciseConfig, pipeline: PipelineConfig, session: SessionMeta) {
    this.exercise = exercise;
    this.filterCfg = pipeline.filter;
    this.width = session.width;
    this.height = session.height;
    this.view = session.view ?? exercise.view?.recommended;

    this.poseFilter = new PoseFilter(this.filterCfg);

    this.requiredPoints = exercise.tracking.required_points;
    this.minVisibility = exercise.tracking.min_visibility;
    this.lostAfterMs = exercise.tracking.lost_after_ms;
    this.recoverAfterMs = exercise.tracking.recover_after_ms;

    this.transitions = exercise.fsm.transitions;
    this.timeouts = exercise.fsm.timeouts ?? [];
    this.state = exercise.fsm.initial;
    this.forFrames = new Array(this.transitions.length).fill(0);

    this.rules = exercise.technique_rules ?? [];
    this.ruleSince = new Array(this.rules.length).fill(null);
  }

  /** Текущее состояние FSM (для HUD формы). */
  get fsmState(): string {
    return this.state;
  }

  /** Число зачтённых повторов. */
  get totalReps(): number {
    return this.repCount;
  }

  get isTrackingLost(): boolean {
    return this.lost;
  }

  // ---------------------------------------------------------------- трекинг

  private visibilityOk(lm: Landmarks, name: string): boolean {
    const point = lm[name];
    return point !== undefined && point[3] >= this.minVisibility;
  }

  private resetFsm(): void {
    this.state = this.exercise.fsm.initial;
    this.stateEnteredMs = null;
    this.repActive = false;
    this.repAgg = {};
    this.forFrames = new Array(this.transitions.length).fill(0);
  }

  // ---------------------------------------------------------------- признаки

  /** Отфильтрованная точка в пикселях или null, если невидима. */
  private pixel(lm: Landmarks, name: string): Point | null {
    const point = lm[name];
    if (point === undefined || point[3] < this.minVisibility) return null;
    return [point[0] * this.width, point[1] * this.height];
  }

  private resolvePoint(
    lm: Landmarks,
    rawNames: Set<string>,
    name: string,
  ): Point | null {
    if (rawNames.has(name) || name in lm) {
      return this.pixel(lm, name);
    }
    const virtual = this.exercise.virtual_points?.[name];
    if (virtual?.kind === 'midpoint') {
      const a = this.resolvePoint(lm, rawNames, virtual.of[0]);
      const b = this.resolvePoint(lm, rawNames, virtual.of[1]);
      if (a === null || b === null) return null;
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    }
    return null;
  }

  private computeFeature(
    feature: FeatureConfig,
    lm: Landmarks,
    rawNames: Set<string>,
    cache: Map<string, number | null>,
  ): number | null {
    if (cache.has(feature.id)) return cache.get(feature.id) ?? null;

    let value: number | null = null;
    switch (feature.kind) {
      case 'angle': {
        const names = feature.points;
        if (!names || names.length !== 3) {
          throw new Error(`angle ${feature.id}: нужны три точки`);
        }
        const points = names.map((name) => this.resolvePoint(lm, rawNames, name));
        if (points.every((point): point is Point => point !== null)) {
          const [a, b, c] = points as [Point, Point, Point];
          value = angleDeg(a[0], a[1], b[0], b[1], c[0], c[1]);
        }
        break;
      }
      case 'tilt_from_vertical': {
        const names = feature.points;
        if (!names || names.length !== 2) {
          throw new Error(`tilt_from_vertical ${feature.id}: нужны две точки`);
        }
        const p1 = this.resolvePoint(lm, rawNames, names[0]);
        const p2 = this.resolvePoint(lm, rawNames, names[1]);
        if (p1 !== null && p2 !== null) value = tiltFromVerticalDeg(p1, p2);
        break;
      }
      case 'point_line_offset': {
        if (!feature.point || !feature.line) {
          throw new Error(`point_line_offset ${feature.id}: нужны point и line`);
        }
        const point = this.resolvePoint(lm, rawNames, feature.point);
        const a = this.resolvePoint(lm, rawNames, feature.line[0]);
        const b = this.resolvePoint(lm, rawNames, feature.line[1]);
        if (point !== null && a !== null && b !== null) {
          value = pointLineOffset(point, a, b);
        }
        break;
      }
      case 'mean_visible': {
        const ids = feature.of ?? [];
        const values = ids
          .map((id) => this.computeFeatureById(id, lm, rawNames, cache))
          .filter((item): item is number => item !== null);
        if (values.length > 0) {
          value = values.reduce((acc, item) => acc + item, 0) / values.length;
        }
        break;
      }
      default:
        throw new Error(`Неизвестный kind признака: ${String(feature.kind)}`);
    }

    cache.set(feature.id, value);
    return value;
  }

  private computeFeatureById(
    featureId: string,
    lm: Landmarks,
    rawNames: Set<string>,
    cache: Map<string, number | null>,
  ): number | null {
    const feature = this.exercise.features.find((item) => item.id === featureId);
    if (!feature) throw new Error(`Признак не определён: ${featureId}`);
    return this.computeFeature(feature, lm, rawNames, cache);
  }

  // ---------------------------------------------------------------- FSM

  private conditionValue(
    condition: Condition,
    features: Record<string, number | null>,
  ): number | null {
    const value = features[condition.feature];
    if (value === null || value === undefined) return null;
    return condition.abs ? Math.abs(value) : value;
  }

  private stepFsm(tMs: number, features: Record<string, number | null>): void {
    for (let index = 0; index < this.transitions.length; index += 1) {
      const transition = this.transitions[index];
      if (transition.from !== this.state) {
        this.forFrames[index] = 0;
        continue;
      }
      const value = this.conditionValue(transition.when, features);
      if (value === null || !compare(value, transition.when.op, transition.when.value)) {
        this.forFrames[index] = 0;
        continue;
      }
      this.forFrames[index] += 1;
      const need = transition.when.for_frames ?? 1;
      if (this.forFrames[index] >= need) {
        this.applyTransition(transition, tMs);
        return;
      }
    }

    for (const timeout of this.timeouts) {
      if (timeout.state === this.state && this.stateEnteredMs !== null) {
        if (tMs - this.stateEnteredMs > timeout.max_ms) {
          this.events.push({
            type: 'fsm_reset',
            reason: 'timeout',
            from_state: this.state,
            t_ms: tMs,
          });
          this.state = timeout.to;
          this.stateEnteredMs = tMs;
          this.repActive = false;
          this.forFrames = new Array(this.transitions.length).fill(0);
          return;
        }
      }
    }
  }

  private applyTransition(transition: TransitionConfig, tMs: number): void {
    this.state = transition.to;
    this.stateEnteredMs = tMs;
    this.forFrames = new Array(this.transitions.length).fill(0);

    for (const action of transition.actions ?? []) {
      if (action === 'start_rep') {
        this.repActive = true;
        this.repT0Ms = tMs;
        this.repAgg = {};
      } else if (action === 'complete_rep') {
        this.completeRep(tMs);
      } else {
        throw new Error(`Неизвестное действие FSM: ${String(action)}`);
      }
    }
  }

  private completeRep(tMs: number): void {
    this.repActive = false;
    this.repCount += 1;

    const metrics: Record<string, number> = {};
    for (const [featureId, aggregate] of Object.entries(this.repAgg)) {
      metrics[`${featureId}_min`] = aggregate.min;
      metrics[`${featureId}_max`] = aggregate.max;
    }

    let correct = true;
    let errors: string[] = [];
    const repQuality = this.exercise.rep_quality;
    if (repQuality) {
      const condition = repQuality.correct_when;
      const suffix = condition.metric === 'rep_min' ? 'min' : 'max';
      const key = `${condition.feature}_${suffix}`;
      const value = metrics[key];
      if (
        value === undefined ||
        !compare(value, condition.op, condition.value)
      ) {
        correct = false;
        errors = [repQuality.on_incorrect.prompt];
      }
    }

    this.events.push({
      type: 'rep_completed',
      rep: this.repCount,
      t_start_ms: this.repT0Ms,
      t_end_ms: tMs,
      correct,
      metrics,
      errors,
    });
  }

  // ---------------------------------------------------------------- правила

  private stepRules(
    tMs: number,
    features: Record<string, number | null>,
    lm: Landmarks,
  ): void {
    for (let index = 0; index < this.rules.length; index += 1) {
      const rule = this.rules[index];
      if (rule.views && (!this.view || !rule.views.includes(this.view))) {
        continue;
      }

      const visibilityOk = (rule.requires_points_visible ?? []).every((name) =>
        this.visibilityOk(lm, name),
      );
      const value = this.conditionValue(rule.when, features);
      const conditionTrue =
        visibilityOk &&
        value !== null &&
        compare(value, rule.when.op, rule.when.value);

      if (!conditionTrue) {
        this.ruleSince[index] = null;
        continue;
      }

      let since = this.ruleSince[index];
      if (since === null) {
        this.ruleSince[index] = tMs;
        since = tMs;
      }
      if (tMs - since < (rule.when.for_ms ?? 0)) continue;

      const last = this.promptFiredMs.get(rule.prompt);
      if (last !== undefined && tMs - last < rule.cooldown_ms) continue;

      this.ruleSince[index] = null;
      this.promptFiredMs.set(rule.prompt, tMs);
      this.events.push({
        type: 'technique_event',
        rule: rule.id,
        prompt_key: rule.prompt,
        severity: rule.severity,
        t_ms: tMs,
      });
    }
  }

  // ---------------------------------------------------------------- кадр

  processFrame(frame: PoseFrame): FrameResult {
    const tMs = frame.t_ms;
    const lmRaw = frame.landmarks;
    this.framesTotal += 1;
    this.tLastMs = tMs;

    const degraded = !this.requiredPoints.every((name) =>
      this.visibilityOk(lmRaw, name),
    );

    const result: FrameResult = {
      t_ms: tMs,
      state: this.state,
      rep_count: this.repCount,
      features: {},
      prompt: null,
    };

    // 1) качество трекинга
    if (!this.lost) {
      if (degraded) {
        if (this.degradedSinceMs === null) this.degradedSinceMs = tMs;
        if (tMs - this.degradedSinceMs >= this.lostAfterMs) {
          this.lost = true;
          this.lostSinceMs = tMs;
          this.filtersResetDone = false;
          this.recoverSinceMs = null;
          this.events.push({ type: 'tracking_lost', t_ms: tMs });
          this.resetFsm();
        }
      } else {
        this.degradedSinceMs = null;
      }
    } else {
      if (
        !this.filtersResetDone &&
        tMs - (this.lostSinceMs ?? tMs) >= this.filterCfg.reset_after_lost_ms
      ) {
        this.poseFilter.reset();
        this.filtersResetDone = true;
      }
      if (!degraded) {
        if (this.recoverSinceMs === null) this.recoverSinceMs = tMs;
        if (tMs - this.recoverSinceMs >= this.recoverAfterMs) {
          this.lost = false;
          this.degradedSinceMs = null;
          this.recoverSinceMs = null;
          this.events.push({ type: 'tracking_recovered', t_ms: tMs });
        }
      } else {
        this.recoverSinceMs = null;
      }
    }

    if (this.lost) {
      result.state = 'NOT_TRACKING';
      result.prompt = 'tracking_lost';
      return result;
    }

    this.framesGood += 1;

    // 2) фильтрация x/y (z и visibility проходят как есть)
    const tSeconds = tMs / 1000;
    const lmFiltered: Landmarks = {};
    for (const name of Object.keys(this.exercise.landmarks)) {
      const point: Landmark | undefined = lmRaw[name];
      if (point === undefined || point[3] < this.minVisibility) continue;
      const [x, y] = this.poseFilter.apply(name, tSeconds, point[0], point[1]);
      lmFiltered[name] = [x, y, point[2], point[3]];
    }

    // 3) признаки
    const rawNames = new Set(Object.keys(this.exercise.landmarks));
    const cache = new Map<string, number | null>();
    for (const feature of this.exercise.features) {
      result.features[feature.id] = this.computeFeature(
        feature,
        lmFiltered,
        rawNames,
        cache,
      );
    }

    // 4) агрегаты активного репа
    if (this.repActive) {
      for (const [featureId, value] of Object.entries(result.features)) {
        if (value === null) continue;
        const aggregate = this.repAgg[featureId];
        if (aggregate === undefined) {
          this.repAgg[featureId] = { min: value, max: value };
        } else {
          aggregate.min = Math.min(aggregate.min, value);
          aggregate.max = Math.max(aggregate.max, value);
        }
      }
    }

    // 5) FSM
    this.stepFsm(tMs, result.features);

    // 6) правила техники
    this.stepRules(tMs, result.features, lmFiltered);

    // подсказка кадра: техника, затем ошибка завершённого репа
    for (let index = this.events.length - 1; index >= 0; index -= 1) {
      const event = this.events[index];
      if (event.type === 'technique_event' && event.t_ms === tMs) {
        result.prompt = event.prompt_key;
        break;
      }
    }
    for (let index = this.events.length - 1; index >= 0; index -= 1) {
      const event = this.events[index];
      if (
        event.type === 'rep_completed' &&
        event.t_end_ms === tMs &&
        event.errors.length > 0
      ) {
        result.prompt = event.errors[0];
        break;
      }
    }

    return result;
  }

  // ---------------------------------------------------------------- итоги

  summary(): EngineSummary {
    const reps = this.events.filter(
      (event): event is RepCompletedEvent => event.type === 'rep_completed',
    );
    const correct = reps.filter((event) => event.correct);

    const techniqueCounts: Record<string, number> = {};
    for (const event of this.events) {
      if (event.type === 'technique_event') {
        techniqueCounts[event.prompt_key] =
          (techniqueCounts[event.prompt_key] ?? 0) + 1;
      }
    }

    const rom: Record<string, number[]> = {};
    for (const event of reps) {
      for (const [key, value] of Object.entries(event.metrics)) {
        const values = rom[key] ?? [];
        values.push(round(value, 1));
        rom[key] = values;
      }
    }

    return {
      exercise_id: this.exercise.id,
      reps: reps.length,
      correct_reps: correct.length,
      correct_ratio:
        reps.length > 0 ? round(correct.length / reps.length, 3) : null,
      rom,
      technique_counts: techniqueCounts,
      tracking_lost_count: this.events.filter(
        (event) => event.type === 'tracking_lost',
      ).length,
      tracked_ratio:
        this.framesTotal > 0
          ? round(this.framesGood / this.framesTotal, 3)
          : null,
      duration_ms: this.tLastMs ?? 0,
    };
  }
}
