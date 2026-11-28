import { SLOTS } from './programSettings';
import type { PilotSession, Slot } from './types';

export type ChartMetric = 'time' | 'vitals';

export interface TimePoint {
  date: string;
  seconds: number;
}

export type VitalField = 'systolic' | 'diastolic' | 'pulse';

export const VITAL_FIELDS: Array<{ key: VitalField; label: string; color: string }> = [
  { key: 'systolic', label: 'Систолическое давление', color: 'var(--chart-systolic)' },
  { key: 'diastolic', label: 'Диастолическое давление', color: 'var(--chart-diastolic)' },
  { key: 'pulse', label: 'Пульс', color: 'var(--chart-pulse)' },
];

export interface VitalPoint {
  date: string;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  [key: string]: string | number | null;
}

type Vitals = { systolic: number[]; diastolic: number[]; pulse: number[] };

function emptyVitals(): Vitals {
  return { systolic: [], diastolic: [], pulse: [] };
}

function addVitals(row: Vitals, session: PilotSession): void {
  if (session.systolic !== null) row.systolic.push(session.systolic);
  if (session.diastolic !== null) row.diastolic.push(session.diastolic);
  if (session.pulse !== null) row.pulse.push(session.pulse);
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export function vitalKey(slot: Slot, field: keyof Vitals): string {
  return `${slot}_${field}`;
}

export function historyBounds(sessions: PilotSession[]): { from: string | null; to: string | null } {
  const dates = sessions
    .filter((session) => session.status === 'COMPLETED')
    .map((session) => session.date)
    .sort();
  return { from: dates[0] ?? null, to: dates[dates.length - 1] ?? null };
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
  const byDate = new Map<string, { total: Vitals; slots: Map<Slot, Vitals> }>();
  for (const session of sessions) {
    if (session.status !== 'COMPLETED' || !session.slot) continue;
    let row = byDate.get(session.date);
    if (!row) {
      row = { total: emptyVitals(), slots: new Map() };
      byDate.set(session.date, row);
    }
    addVitals(row.total, session);
    const slotRow = row.slots.get(session.slot) ?? emptyVitals();
    addVitals(slotRow, session);
    row.slots.set(session.slot, slotRow);
  }
  return [...byDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, row]) => {
      const point: VitalPoint = {
        date,
        systolic: average(row.total.systolic),
        diastolic: average(row.total.diastolic),
        pulse: average(row.total.pulse),
      };
      for (const { key: slot } of SLOTS) {
        const slotRow = row.slots.get(slot) ?? emptyVitals();
        point[vitalKey(slot, 'systolic')] = average(slotRow.systolic);
        point[vitalKey(slot, 'diastolic')] = average(slotRow.diastolic);
        point[vitalKey(slot, 'pulse')] = average(slotRow.pulse);
      }
      return point;
    });
}
