/**
 * One Euro Filter (Casiez et al.), `docs/algo-spec.md` §3.
 * Порт `tools/reference_engine.py` без изменений поведения.
 */

import type { FilterConfig } from './types';

export class OneEuroScalar {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;

  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev: number | null = null;

  constructor(minCutoffHz: number, beta: number, derivativeCutoffHz: number) {
    this.minCutoff = minCutoffHz;
    this.beta = beta;
    this.dCutoff = derivativeCutoffHz;
  }

  reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  private static alpha(cutoffHz: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoffHz);
    return 1 / (1 + tau / dt);
  }

  filter(tSeconds: number, x: number): number {
    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = x;
      this.tPrev = tSeconds;
      this.dxPrev = 0;
      return x;
    }
    const dt = Math.max(tSeconds - this.tPrev, 1e-3);
    const dx = (x - this.xPrev) / dt;
    const alphaD = OneEuroScalar.alpha(this.dCutoff, dt);
    const dxHat = alphaD * dx + (1 - alphaD) * this.dxPrev;
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const alpha = OneEuroScalar.alpha(cutoff, dt);
    const xHat = alpha * x + (1 - alpha) * this.xPrev;

    this.xPrev = xHat;
    this.dxPrev = dxHat;
    this.tPrev = tSeconds;
    return xHat;
  }
}

/** Фильтрует x и y каждой точки независимо; z и visibility — нет. */
export class PoseFilter {
  private readonly params: FilterConfig;
  private readonly filters = new Map<
    string,
    [OneEuroScalar, OneEuroScalar]
  >();

  constructor(params: FilterConfig) {
    this.params = params;
  }

  private pair(name: string): [OneEuroScalar, OneEuroScalar] {
    let pair = this.filters.get(name);
    if (!pair) {
      pair = [
        new OneEuroScalar(
          this.params.min_cutoff_hz,
          this.params.beta,
          this.params.derivative_cutoff_hz,
        ),
        new OneEuroScalar(
          this.params.min_cutoff_hz,
          this.params.beta,
          this.params.derivative_cutoff_hz,
        ),
      ];
      this.filters.set(name, pair);
    }
    return pair;
  }

  apply(name: string, tSeconds: number, x: number, y: number): [number, number] {
    const [fx, fy] = this.pair(name);
    return [fx.filter(tSeconds, x), fy.filter(tSeconds, y)];
  }

  reset(): void {
    this.filters.clear();
  }
}
