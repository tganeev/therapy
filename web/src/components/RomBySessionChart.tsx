// График «ROM по сессиям»: лучшее значение первичной метрики упражнения.

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ExerciseId, Session } from '../api/types';
import { romBySession } from '../lib/aggregates';
import { metricLabel, primaryMetric } from '../lib/exercises';

export function RomBySessionChart({
  sessions,
  exerciseId,
}: {
  sessions: Session[];
  exerciseId: ExerciseId;
}) {
  const metric = primaryMetric(exerciseId);
  const data = romBySession(sessions, exerciseId);
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4eaee" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: '#5b6b7a' }}
          interval="preserveStartEnd"
          minTickGap={18}
        />
        <YAxis
          domain={['auto', 'auto']}
          tick={{ fontSize: 11, fill: '#5b6b7a' }}
          unit="°"
          width={52}
        />
        <Tooltip
          formatter={(value) => [
            value === null ? '—' : `${Math.round(Number(value))} °`,
            metricLabel(metric.key),
          ]}
          labelFormatter={(label, payload) => {
            const point = payload?.[0]?.payload as
              | { perRep: number[] }
              | undefined;
            const reps = point?.perRep?.length
              ? ` (повторы: ${point.perRep.map((v) => Math.round(v)).join(', ')})`
              : '';
            return [`${label}${reps}`];
          }}
        />
        <Line
          type="monotone"
          dataKey="value"
          name={metricLabel(metric.key)}
          stroke="#0f766e"
          strokeWidth={2}
          dot={{ r: 3, fill: '#0f766e' }}
          activeDot={{ r: 5 }}
          connectNulls
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
