// Метаданные упражнений — из общих конфигов exercises/*.json (единый источник
// истины вместе с Android-клиентом и эталонным движком).

import squatConfig from '../../../exercises/squat.json';
import kneeFlexionConfig from '../../../exercises/knee_flexion.json';
import shoulderAbductionConfig from '../../../exercises/shoulder_abduction.json';
import type { ExerciseId } from '../api/types';

interface ExerciseConfig {
  id: string;
  title: string;
  prompts: Record<string, string>;
  rep_quality: {
    correct_when: { metric: 'rep_min' | 'rep_max'; feature: string };
    on_incorrect: { prompt: string };
  };
}

export const EXERCISE_CONFIGS: Record<ExerciseId, ExerciseConfig> = {
  squat: squatConfig as ExerciseConfig,
  knee_flexion: kneeFlexionConfig as ExerciseConfig,
  shoulder_abduction: shoulderAbductionConfig as ExerciseConfig,
};

export const EXERCISE_IDS = Object.keys(EXERCISE_CONFIGS) as ExerciseId[];

export function exerciseTitle(id: string): string {
  return EXERCISE_CONFIGS[id as ExerciseId]?.title ?? id;
}

/** Текст подсказки по ключу (prompt_key) из конфига упражнения. */
export function promptText(exerciseId: ExerciseId, promptKey: string): string {
  const prompts = EXERCISE_CONFIGS[exerciseId]?.prompts;
  return prompts?.[promptKey] ?? promptKey;
}

/** Человекочитаемые названия метрик ROM (ключи вида `knee_angle_min`),
 *  покрывают все признаки трёх упражнений MVP. */
const METRIC_LABELS: Record<string, string> = {
  knee_angle_min: 'Мин. угол колена, °',
  knee_angle_max: 'Макс. угол колена, °',
  knee_angle_left_min: 'Мин. угол колена слева, °',
  knee_angle_left_max: 'Макс. угол колена слева, °',
  knee_angle_right_min: 'Мин. угол колена справа, °',
  knee_angle_right_max: 'Макс. угол колена справа, °',
  arm_torso_angle_min: 'Мин. угол рука–корпус, °',
  arm_torso_angle_max: 'Макс. угол рука–корпус, °',
  torso_tilt_min: 'Мин. наклон корпуса, °',
  torso_tilt_max: 'Макс. наклон корпуса, °',
  knee_valgus_left_min: 'Мин. откл. колена слева',
  knee_valgus_left_max: 'Макс. откл. колена слева',
  knee_valgus_right_min: 'Мин. откл. колена справа',
  knee_valgus_right_max: 'Макс. откл. колена справа',
};

export function metricLabel(key: string): string {
  return METRIC_LABELS[key] ?? key;
}

export interface PrimaryMetric {
  /** Ключ метрики в rom/агрегатах, например `knee_angle_min`. */
  key: string;
  /** Что означает «лучший» результат: минимум (сгибание) или максимум. */
  better: 'lower' | 'higher';
}

/** Главная метрика упражнения — выводится из rep_quality конфига. */
export function primaryMetric(exerciseId: ExerciseId): PrimaryMetric {
  const cfg = EXERCISE_CONFIGS[exerciseId];
  const { metric, feature } = cfg.rep_quality.correct_when;
  return {
    key: `${feature}_${metric === 'rep_min' ? 'min' : 'max'}`,
    better: metric === 'rep_min' ? 'lower' : 'higher',
  };
}

/** Лучшее значение метрики по всем повторам сессии (null — данных нет). */
export function bestMetricValue(
  values: number[] | undefined,
  better: 'lower' | 'higher',
): number | null {
  if (!values || values.length === 0) return null;
  return better === 'lower'
    ? Math.min(...values)
    : Math.max(...values);
}
