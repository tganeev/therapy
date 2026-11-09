/**
 * Загрузка конфигов упражнений и pipeline.
 *
 * Конфиги лежат вне `web/` (единый источник истины с Android и Python),
 * поэтому импортируются через Vite glob: новый `exercises/*.json` с валидным
 * `id` подхватывается автоматически, без правки списков в коде.
 */

import pipelineJson from '../../../configs/pipeline.json';
import type { ExerciseConfig, PipelineConfig } from './types';

const modules = import.meta.glob('../../../exercises/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

function isExerciseConfig(value: unknown): value is ExerciseConfig {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    Array.isArray(candidate.features) &&
    typeof candidate.fsm === 'object' &&
    candidate.fsm !== null &&
    typeof candidate.tracking === 'object' &&
    candidate.tracking !== null &&
    typeof candidate.landmarks === 'object' &&
    candidate.landmarks !== null
  );
}

const registry: Record<string, ExerciseConfig> = {};
for (const value of Object.values(modules)) {
  if (isExerciseConfig(value)) {
    registry[value.id] = value;
  }
}

export const PIPELINE = pipelineJson as unknown as PipelineConfig;
export const EXERCISE_CONFIGS: Readonly<Record<string, ExerciseConfig>> = registry;
export const EXERCISE_IDS: string[] = Object.keys(registry).sort();

export function getExerciseConfig(id: string): ExerciseConfig {
  const config = registry[id];
  if (!config) throw new Error(`Неизвестное упражнение: ${id}`);
  return config;
}

/** Текст подсказки из конфига упражнения; null, если ключа нет. */
export function exercisePrompt(id: string, key: string): string | null {
  return registry[id]?.prompts[key] ?? null;
}

/** Человеческое название упражнения (fallback — id). */
export function exerciseTitle(id: string): string {
  return registry[id]?.title ?? id;
}

/** Рекомендованный ракурс упражнения. */
export function recommendedView(id: string): string | undefined {
  return registry[id]?.view?.recommended;
}
