/**
 * Геометрия movement-engine, `docs/algo-spec.md` §2.
 * Углы считаются в пиксельных координатах, чтобы не искажаться на
 * неквадратном кадре.
 */

export type Point = readonly [number, number];

export function angleDeg(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): number {
  const bax = ax - bx;
  const bay = ay - by;
  const bcx = cx - bx;
  const bcy = cy - by;
  const denominator = Math.hypot(bax, bay) * Math.hypot(bcx, bcy);
  const cosine = (bax * bcx + bay * bcy) / denominator;
  return (Math.acos(Math.max(-1, Math.min(1, cosine))) * 180) / Math.PI;
}

export function tiltFromVerticalDeg(p1: Point, p2: Point): number {
  const dx = Math.abs(p2[0] - p1[0]);
  const dy = Math.abs(p2[1] - p1[1]);
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

/**
 * Горизонтальное отклонение `point` от прямой `a-b`, нормированное на
 * dist(point, a). Горизонтальная проекция t считается по y.
 */
export function pointLineOffset(point: Point, a: Point, b: Point): number {
  if (Math.abs(b[1] - a[1]) < 1e-6) return 0;
  const t = (point[1] - a[1]) / (b[1] - a[1]);
  const lineX = a[0] + t * (b[0] - a[0]);
  const distance = Math.hypot(point[0] - a[0], point[1] - a[1]);
  if (distance < 1e-6) return 0;
  return (point[0] - lineX) / distance;
}
