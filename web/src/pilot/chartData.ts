import type { PilotSession } from './types';

export type ChartMetric = 'time' | 'vitals';

export interface TimePoint {
  date: string;
  seconds: number;
}

export interface VitalPoint {
  date: string;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export function timeSeries(sessions: PilotSession[]): TimePoint[] {
  const byDate = new Map<string, number>();
  for (const session of sessions) {
    if (session.status !== 'COMPLETED' || !session.duration_seconds) continue;
    byDate.set(
      session.date,
      (byDate.get(session.date) ?? 0) + session.duration_seconds,
    );
  }
  return [...byDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, seconds]) => ({ date, seconds }));
}

export function vitalSeries(sessions: PilotSession[]): VitalPoint[] {
  const byDate = new Map<string, { systolic: number[]; diastolic: number[]; pulse: number[] }>();
  for (const session of sessions) {
    if (session.status !== 'COMPLETED') continue;
    let row = byDate.get(session.date);
    if (!row) {
      row = { systolic: [], diastolic: [], pulse: [] };
      byDate.set(session.date, row);
    }
    if (session.systolic !== null) row.systolic.push(session.systolic);
    if (session.diastolic !== null) row.diastolic.push(session.diastolic);
    if (session.pulse !== null) row.pulse.push(session.pulse);
  }
  return [...byDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, row]) => ({
      date,
      systolic: average(row.systolic),
      diastolic: average(row.diastolic),
      pulse: average(row.pulse),
    }));
}
