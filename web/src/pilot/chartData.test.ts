import { describe, expect, it } from 'vitest';
import { historyBounds, timeSeries, vitalKey, vitalSeries } from './chartData';
import type { PilotSession } from './types';

function session(
  date: string,
  durationSeconds: number | null,
  systolic: number | null,
  pulse: number | null,
): PilotSession {
  return {
    id: `${date}-${durationSeconds}`,
    date,
    slot: 'morning',
    status: 'COMPLETED',
    duration_seconds: durationSeconds,
    systolic,
    diastolic: systolic === null ? null : systolic - 40,
    pulse,
    reps_done: 10,
    reps_plan: 10,
  };
}

describe('pilot history chart data', () => {
  it('находит границы истории выполненных занятий', () => {
    expect(historyBounds([
      { ...session('2026-11-25', 600, null, null) },
      { ...session('2026-11-20', 600, null, null) },
      { ...session('2026-11-30', 600, null, null), status: 'PENDING' as const },
    ])).toEqual({ from: '2026-11-20', to: '2026-11-25' });
  });

  it('суммирует время выполненных комплексов по датам', () => {
    const rows = [
      session('2026-11-25', 600, null, null),
      session('2026-11-25', 480, null, null),
      { ...session('2026-11-26', 700, null, null), status: 'PENDING' as const },
    ];
    expect(timeSeries(rows)).toEqual([
      { date: '2026-11-25', seconds: 1080 },
    ]);
  });

  it('усредняет давление и пульс по датам и слотам', () => {
    const rows = vitalSeries([
      session('2026-11-25', 600, 120, 72),
      session('2026-11-25', 600, 130, 80),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      date: '2026-11-25',
      systolic: 125,
      diastolic: 85,
      pulse: 76,
    });
    expect(rows[0][vitalKey('morning', 'systolic')]).toBe(125);
    expect(rows[0][vitalKey('day', 'systolic')]).toBeNull();
  });
});
