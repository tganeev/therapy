import { describe, expect, it } from 'vitest';
import {
  complexesTotal,
  defaultSettings,
  exercisesTotal,
  normalizeSettings,
  repsPerComplex,
  THRESHOLDS_BY_DIFFICULTY,
} from './programSettings';

describe('реабилитация после инсульта', () => {
  it('использует настройки мобильного приложения по умолчанию', () => {
    const settings = defaultSettings();
    expect(settings.duration_days).toBe(120);
    expect(settings.exercises.map((item) => item.exercise_id)).toEqual([
      'ex1', 'ex2', 'ex3', 'ex4', 'ex5', 'ex6',
    ]);
    expect(settings.exercises[0]).toMatchObject({
      sets: 2,
      reps: 5,
      rest_seconds: 10,
      difficulty: 'MEDIUM',
      use_custom_thresholds: false,
    });
    expect(repsPerComplex(settings)).toBe(60);
    expect(complexesTotal(settings)).toBe(240);
    expect(exercisesTotal(settings)).toBe(1440);
  });

  it('нормализует сохранённые настройки и пороги сложности', () => {
    const settings = normalizeSettings({
      duration_days: 500,
      exercises: [
        {
          exercise_id: 'ex1',
          sets: 30,
          reps: 0,
          rest_seconds: 999,
          difficulty: 'HARD',
          use_custom_thresholds: false,
        },
      ],
    });
    expect(settings.duration_days).toBe(365);
    expect(settings.exercises[0]).toMatchObject({
      sets: 20,
      reps: 1,
      rest_seconds: 300,
      difficulty: 'HARD',
    });
    expect(settings.exercises[0].custom_thresholds).toEqual(
      THRESHOLDS_BY_DIFFICULTY.HARD,
    );
  });
});
