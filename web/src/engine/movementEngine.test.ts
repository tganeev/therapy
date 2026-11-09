/**
 * Блокирующий паритет TS-движка с golden-фикстурами.
 *
 * Повторяет проверку `tools/reference_engine.py::check_fixture`: число
 * повторов, корректность каждого, потеря трекинга, диапазоны подсказок и
 * метрики с допуском. Любое расхождение — падение теста.
 */

import { describe, expect, it } from 'vitest';

import { EXERCISE_CONFIGS, PIPELINE } from './config';
import { MovementEngine } from './movementEngine';
import type { Fixture, FixtureExpected, RepCompletedEvent } from './types';

const fixtureModules = import.meta.glob('../../../fixtures/*/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Fixture>;

const fixtures = Object.entries(fixtureModules)
  .map(([path, fixture]) => ({ name: path.replace('../../../', ''), fixture }))
  .sort((a, b) => a.name.localeCompare(b.name));

function runFixture(fixture: Fixture): MovementEngine {
  const config = EXERCISE_CONFIGS[fixture.exercise];
  if (!config) throw new Error(`Нет конфига для ${fixture.exercise}`);
  const engine = new MovementEngine(config, PIPELINE, fixture);
  for (const frame of fixture.frames) {
    engine.processFrame(frame);
  }
  return engine;
}

function checkFixture(fixture: Fixture): string[] {
  const problems: string[] = [];
  const engine = runFixture(fixture);
  const summary = engine.summary();
  const reps = engine.events.filter(
    (event): event is RepCompletedEvent => event.type === 'rep_completed',
  );
  const expected: FixtureExpected = fixture.expected ?? {};

  if (
    expected.rep_count !== undefined &&
    summary.reps !== expected.rep_count
  ) {
    problems.push(`rep_count: ${summary.reps} != ${expected.rep_count}`);
  }

  if (expected.reps_correct !== undefined) {
    const actual = reps.map((event) => event.correct);
    if (actual.length !== expected.reps_correct.length ||
        actual.some((value, index) => value !== expected.reps_correct?.[index])) {
      problems.push(
        `reps_correct: [${actual.join(', ')}] != [${expected.reps_correct.join(', ')}]`,
      );
    }
  }

  if (
    expected.tracking_lost_count !== undefined &&
    summary.tracking_lost_count !== expected.tracking_lost_count
  ) {
    problems.push(
      `tracking_lost_count: ${summary.tracking_lost_count} != ${expected.tracking_lost_count}`,
    );
  }

  for (const [key, bounds] of Object.entries(expected.technique_events ?? {})) {
    const actual = summary.technique_counts[key] ?? 0;
    if (actual < bounds[0] || actual > bounds[1]) {
      problems.push(
        `technique_events[${key}]: ${actual} вне [${bounds[0]}, ${bounds[1]}]`,
      );
    }
  }

  const tolerance = expected.metrics_tolerance ?? 3;
  for (const [key, values] of Object.entries(expected.metrics ?? {})) {
    const actual = summary.rom[key];
    if (!actual || actual.length !== values.length) {
      problems.push(`metrics[${key}]: нет значений или другое число`);
      continue;
    }
    actual.forEach((value, index) => {
      if (Math.abs(value - values[index]) > tolerance) {
        problems.push(
          `metrics[${key}][${index}]: ${value} != ${values[index]} (±${tolerance})`,
        );
      }
    });
  }

  return problems;
}

describe('movement-engine: паритет с golden-фикстурами', () => {
  it('находит фикстуры всех трёх упражнений', () => {
    const exercises = new Set(fixtures.map(({ fixture }) => fixture.exercise));
    expect([...exercises].sort()).toEqual(
      ['knee_flexion', 'shoulder_abduction', 'squat'].sort(),
    );
  });

  for (const { name, fixture } of fixtures) {
    it(name, () => {
      const problems = checkFixture(fixture);
      expect(problems, problems.join('\n')).toEqual([]);
    });
  }
});
