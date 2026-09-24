// График «Корректные повторы по дням»: стек корректных/некорректных.

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Session } from '../api/types';
import { repsByDay } from '../lib/aggregates';

export function RepsByDayChart({ sessions }: { sessions: Session[] }) {
  const data = repsByDay(sessions, 14);
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4eaee" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: '#5b6b7a' }}
          interval="preserveStartEnd"
          minTickGap={18}
        />
        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5b6b7a' }} />
        <Tooltip
          cursor={{ fill: 'rgba(15, 118, 110, 0.06)' }}
          formatter={(value, name) => [value, name]}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar
          dataKey="correct"
          name="Корректные"
          stackId="reps"
          fill="#0f766e"
          maxBarSize={22}
        />
        <Bar
          dataKey="incorrect"
          name="С ошибками"
          stackId="reps"
          fill="#e2a63d"
          maxBarSize={22}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
