import { describe, expect, it } from 'vitest';

import { getExerciseConfig, type Landmarks } from '../engine';
import { analyzeFrameHints, type RawPoint } from './frameHints';

const config = getExerciseConfig('squat');

function landmark(x: number, y: number, visibility = 0.95): [number, number, number, number] {
  return [x, y, 0, visibility];
}

function body(scale = 1, offsetY = 0): { named: Landmarks; raw: RawPoint[] } {
  const named: Landmarks = {};
  for (const name of Object.keys(config.landmarks)) {
    const point = config.landmarks[name];
    const y = 0.1 + point * 0.001 + offsetY;
    named[name] = landmark(0.5, y, 0.95);
  }
  const raw: RawPoint[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    visibility: 0.9,
  }));
  // Тело ростом 0.8 кадра: голова 0.1, стопы 0.9.
  raw[0] = { x: 0.5, y: 0.1 + offsetY, visibility: 0.95 };
  raw[11] = { x: 0.4, y: 0.2 + offsetY, visibility: 0.95 };
  raw[12] = { x: 0.6, y: 0.2 + offsetY, visibility: 0.95 };
  raw[23] = { x: 0.45, y: 0.5 + offsetY, visibility: 0.95 };
  raw[24] = { x: 0.55, y: 0.5 + offsetY, visibility: 0.95 };
  raw[25] = { x: 0.45, y: 0.7 + offsetY, visibility: 0.95 };
  raw[26] = { x: 0.55, y: 0.7 + offsetY, visibility: 0.95 };
  raw[27] = { x: 0.45, y: 0.9 + offsetY, visibility: 0.95 };
  raw[28] = { x: 0.55, y: 0.9 + offsetY, visibility: 0.95 };
  void scale;
  return { named, raw };
}

describe('frameHints', () => {
  it('тёмный кадр важнее остальных подсказок', () => {
    const { named, raw } = body();
    const hints = analyzeFrameHints(named, raw, config, 30);
    expect(hints.lighting).toBe('dark');
    expect(hints.primary.key).toBe('light-dark');
  });

  it('сообщает, каких точек не хватает', () => {
    const { named, raw } = body();
    delete named.right_ankle;
    const hints = analyzeFrameHints(named, raw, config, 128);
    expect(hints.missing).toContain('right_ankle');
    expect(hints.primary.key).toBe('missing-some');
    expect(hints.primary.text).toContain('стопа');
  });

  it('просит подойти ближе, если тело маленькое', () => {
    const { named, raw } = body();
    for (const index of [0, 11, 12, 23, 24, 25, 26, 27, 28]) {
      raw[index] = { x: 0.5, y: 0.4 + index * 0.002, visibility: 0.95 };
    }
    const hints = analyzeFrameHints(named, raw, config, 128);
    expect(hints.distance).toBe('far');
    expect(hints.primary.key).toBe('distance-far');
  });

  it('хороший кадр — зелёная подсказка', () => {
    const { named, raw } = body();
    const hints = analyzeFrameHints(named, raw, config, 128);
    expect(hints.fullyInFrame).toBe(true);
    expect(hints.primary.key).toBe('good');
  });

  it('яркий свет — предупреждение', () => {
    const { named, raw } = body();
    const hints = analyzeFrameHints(named, raw, config, 240);
    expect(hints.lighting).toBe('bright');
    expect(hints.primary.key).toBe('light-bright');
  });
});
