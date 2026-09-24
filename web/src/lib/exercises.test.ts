import { describe, expect, it } from 'vitest';
import type { ExerciseId } from '../api/types';
import { bestMetricValue, exerciseTitle, primaryMetric, promptText } from './exercises';

describe('primaryMetric', () => {
  it('выводится из rep_quality конфига', () => {
    expect(primaryMetric('squat')).toEqual({
      key: 'knee_angle_min',
      better: 'lower',
    });
    expect(primaryMetric('knee_flexion')).toEqual({
      key: 'knee_angle_min',
      better: 'lower',
    });
    expect(primaryMetric('shoulder_abduction')).toEqual({
      key: 'arm_torso_angle_max',
      better: 'higher',
    });
  });
});

describe('bestMetricValue', () => {
  it('минимум или максимум в зависимости от направления', () => {
    expect(bestMetricValue([85, 90, 80], 'lower')).toBe(80);
    expect(bestMetricValue([85, 90, 80], 'higher')).toBe(90);
    expect(bestMetricValue([], 'lower')).toBeNull();
    expect(bestMetricValue(undefined, 'lower')).toBeNull();
  });
});

describe('метаданные упражнений', () => {
  it('заголовки и подсказки из общих конфигов', () => {
    expect(exerciseTitle('squat')).toBe('Присед');
    expect(exerciseTitle('knee_flexion')).toBe('Сгибание колена');
    expect(promptText('squat', 'knee_direction')).toBe(
      'Проверьте направление колена относительно стопы',
    );
    expect(promptText('shoulder_abduction', 'torso')).toBe(
      'Не наклоняйте корпус',
    );
  });

  it('неизвестный ключ возвращается как есть', () => {
    expect(promptText('squat' as ExerciseId, 'unknown_key')).toBe('unknown_key');
  });
});
