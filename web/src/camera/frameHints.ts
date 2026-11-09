/**
 * Подсказки по кадру: освещение, дистанция и полнота попадания в объектив.
 *
 * Чистые функции без DOM — их можно тестировать отдельно от камеры.
 */

import type { ExerciseConfig, Landmarks } from '../engine';

export type Lighting = 'dark' | 'ok' | 'bright';
export type Distance = 'unknown' | 'far' | 'good' | 'close';
export type HintTone = 'good' | 'warn' | 'bad';

export interface Hint {
  key: string;
  text: string;
  tone: HintTone;
}

export interface FrameHints {
  lighting: Lighting;
  distance: Distance;
  fullyInFrame: boolean;
  missing: string[];
  primary: Hint;
}

export interface RawPoint {
  x: number;
  y: number;
  visibility?: number;
}

const POINT_LABELS: Record<string, string> = {
  left_shoulder: 'плечо',
  right_shoulder: 'плечо',
  left_hip: 'бедро',
  right_hip: 'бедро',
  left_knee: 'колено',
  right_knee: 'колено',
  left_ankle: 'стопа',
  right_ankle: 'стопа',
  left_foot_index: 'стопа',
  right_foot_index: 'стопа',
  left_elbow: 'локоть',
  right_elbow: 'локоть',
};

/** Ключевые точки для оценки роста/дистанции: голова, плечи, бёдра, колени, стопы. */
const BODY_POINTS = [0, 11, 12, 23, 24, 25, 26, 27, 28];

const VISIBILITY = 0.5;
const FRAME_MARGIN = 0.02;

function pointLabel(name: string): string {
  return POINT_LABELS[name] ?? name.replaceAll('_', ' ');
}

function uniqueLabels(names: string[]): string[] {
  return [...new Set(names.map(pointLabel))];
}

export function analyzeFrameHints(
  named: Landmarks,
  raw: readonly RawPoint[],
  config: ExerciseConfig,
  luma: number,
  zoom = 1,
): FrameHints {
  const minVisibility = config.tracking.min_visibility;
  const padding = zoom < 1 ? (1 - zoom) / 2 : 0;

  const missing: string[] = [];
  let outOfFrame = false;
  for (const name of config.tracking.required_points) {
    const point = named[name];
    if (!point || point[3] < minVisibility) {
      missing.push(name);
      continue;
    }
    // При уменьшении кадр лежит с полями: переводим обратно в координаты
    // исходного кадра, чтобы «полностью в кадре» не врало.
    const x = zoom < 1 ? (point[0] - padding) / zoom : point[0];
    const y = zoom < 1 ? (point[1] - padding) / zoom : point[1];
    if (
      x < FRAME_MARGIN ||
      x > 1 - FRAME_MARGIN ||
      y < FRAME_MARGIN ||
      y > 1 - FRAME_MARGIN
    ) {
      outOfFrame = true;
    }
  }

  const visibleBody = BODY_POINTS.map((index) => raw[index]).filter(
    (point): point is RawPoint =>
      point !== undefined && (point.visibility ?? 1) >= VISIBILITY,
  );
  let distance: Distance = 'unknown';
  if (visibleBody.length >= 3) {
    const ys = visibleBody.map((point) => point.y);
    // Лендмарки нормированы к зум-кропу: делим на zoom, чтобы дистанция
    // отражала реальный размер человека в кадре камеры, а не масштаб.
    const height = (Math.max(...ys) - Math.min(...ys)) / Math.max(zoom, 1);
    if (height < 0.35) distance = 'far';
    else if (height > 0.9) distance = 'close';
    else distance = 'good';
  }

  const lighting: Lighting = luma < 55 ? 'dark' : luma > 205 ? 'bright' : 'ok';
  const fullyInFrame = missing.length === 0 && !outOfFrame;

  let primary: Hint;
  if (lighting === 'dark') {
    primary = {
      key: 'light-dark',
      text: 'Темно. Включите свет или повернитесь к окну.',
      tone: 'warn',
    };
  } else if (lighting === 'bright') {
    primary = {
      key: 'light-bright',
      text: 'Слишком яркий свет. Уберите источник из кадра.',
      tone: 'warn',
    };
  } else if (missing.length === config.tracking.required_points.length) {
    primary = {
      key: 'missing-all',
      text: 'Вас не видно. Встаньте так, чтобы камера видела всё тело.',
      tone: 'bad',
    };
  } else if (missing.length > 0) {
    primary = {
      key: 'missing-some',
      text: `Не видно: ${uniqueLabels(missing).join(', ')}. Отойдите немного назад.`,
      tone: 'bad',
    };
  } else if (outOfFrame) {
    primary = {
      key: 'frame-edge',
      text: 'Вы не полностью в кадре. Отойдите назад или наклоните камеру.',
      tone: 'warn',
    };
  } else if (distance === 'far') {
    primary = {
      key: 'distance-far',
      text: 'Подойдите ближе к камере.',
      tone: 'warn',
    };
  } else if (distance === 'close') {
    primary = {
      key: 'distance-close',
      text: 'Отойдите немного назад.',
      tone: 'warn',
    };
  } else {
    primary = {
      key: 'good',
      text: 'Отлично, вы полностью в кадре.',
      tone: 'good',
    };
  }

  return { lighting, distance, fullyInFrame, missing, primary };
}

export function lightingLabel(lighting: Lighting): string {
  return lighting === 'dark' ? 'темно' : lighting === 'bright' ? 'ярко' : 'норма';
}

export function distanceLabel(distance: Distance): string {
  switch (distance) {
    case 'far':
      return 'далеко';
    case 'close':
      return 'близко';
    case 'good':
      return 'норма';
    default:
      return '—';
  }
}
