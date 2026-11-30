import { describe, expect, it } from 'vitest';
import {
  completionPercent,
  complexesTotal,
  defaultExercise,
  defaultSettings,
  enabledSlots,
  exercisesTotal,
  normalizeSettings,
  repsPerComplex,
  THRESHOLDS_BY_DIFFICULTY,
  withMeasurementLast,
} from './programSettings';

describe('реабилитация после инсульта', () => {
  it('использует настройки мобильного приложения по умолчанию', () => {
    const settings = defaultSettings();
    expect(settings.duration_days).toBe(120);
    expect(enabledSlots(settings)).toEqual(['morning', 'day', 'evening']);
    expect(settings.complexes.morning.exercises.map((item) => item.exercise_id)).toEqual([
      'ex1', 'ex2', 'ex3', 'ex4', 'ex5', 'ex6', 'ex7',
    ]);
    expect(settings.complexes.day.exercises[0]).toMatchObject({
      sets: 2,
      reps: 5,
      rest_seconds: 10,
      difficulty: 'MEDIUM',
      use_custom_thresholds: false,
    });
    expect(repsPerComplex(settings)).toBe(61);
    expect(complexesTotal(settings)).toBe(360);
    expect(exercisesTotal(settings)).toBe(2520);
  });

  it('нормализует сохранённые настройки и пороги сложности', () => {
    const settings = normalizeSettings({
      duration_days: 500,
      complexes: {
        morning: { enabled: false, exercises: [] },
        day: {
          enabled: true,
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
        },
        evening: { enabled: false, exercises: [] },
      },
    });
    expect(settings.duration_days).toBe(365);
    expect(enabledSlots(settings)).toEqual(['day']);
    expect(settings.complexes.day.exercises[0]).toMatchObject({
      exercise_id: 'ex1',
      sets: 20,
      reps: 1,
      rest_seconds: 300,
      difficulty: 'HARD',
    });
    expect(settings.complexes.day.exercises[0].custom_thresholds).toEqual(
      THRESHOLDS_BY_DIFFICULTY.HARD,
    );
    expect(complexesTotal(settings)).toBe(365);
    expect(exercisesTotal(settings)).toBe(365);
  });

  it('возвращает настройки для упражнения, удалённого из комплекса', () => {
    const exercise = defaultExercise('ex3');
    expect(exercise).toMatchObject({
      exercise_id: 'ex3',
      name: 'Когти',
      sets: 2,
      reps: 5,
      rest_seconds: 10,
      difficulty: 'MEDIUM',
    });
    expect(exercise?.custom_thresholds).toEqual(THRESHOLDS_BY_DIFFICULTY.MEDIUM);
    expect(defaultExercise('unknown')).toBeUndefined();
  });

  it('держит замер давления последним заданием в комплексе', () => {
    const settings = normalizeSettings({
      complexes: {
        morning: {
          enabled: true,
          exercises: [
            { exercise_id: 'ex7', sets: 1, reps: 1 },
            { exercise_id: 'ex1', sets: 3, reps: 8 },
          ],
        },
        day: { enabled: false, exercises: [] },
        evening: { enabled: false, exercises: [] },
      },
    });
    expect(settings.complexes.morning.exercises.map((item) => item.exercise_id)).toEqual([
      'ex1', 'ex7',
    ]);
    expect(
      withMeasurementLast([
        { exercise_id: 'ex7' },
        { exercise_id: 'ex3' },
        { exercise_id: 'ex2' },
      ]).map((item) => item.exercise_id),
    ).toEqual(['ex3', 'ex2', 'ex7']);
  });

  it('понимает старые настройки без комплексов', () => {
    const settings = normalizeSettings({
      duration_days: 10,
      exercises: [{ exercise_id: 'ex6', sets: 3, reps: 4 }],
    });
    expect(enabledSlots(settings)).toEqual(['morning', 'day', 'evening']);
    expect(settings.complexes.evening.exercises).toHaveLength(1);
    expect(settings.complexes.evening.exercises[0].exercise_id).toBe('ex6');
  });

  it('считает процент выполнения комплекса', () => {
    expect(completionPercent(30, 60)).toBe(0.5);
    expect(completionPercent(90, 60)).toBe(1);
    expect(completionPercent(null, 60)).toBeNull();
  });
});
