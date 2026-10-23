// Мини-график динамики корректности по последним сессиям (форма 6).

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Session } from '../api/types';

export function MiniTrendChart({
  sessions,
  limit = 5,
}: {
  sessions: Session[];
  limit?: number;
}) {
  const data = [...sessions]
    .sort((a, b) => a.started_at.localeCompare(b.started_at))
    .slice(-limit)
    .map((session) => ({
      label: new Date(session.started_at).toLocaleDateString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
      }),
      value:
        session.summary.correct_ratio === null
          ? null
          : Math.round(session.summary.correct_ratio * 100),
    }));

  return (
    <ResponsiveContainer width="100%" height={180}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4eaee" />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 11, fill: '#5b6b7a' }}
          interval="preserveStartEnd"
          minTickGap={12}
        />
        <YAxis
          domain={[0, 100]}
          ticks={[0, 50, 100]}
          tick={{ fontSize: 11, fill: '#5b6b7a' }}
          unit="%"
          width={44}
        />
        <Tooltip
          formatter={(value) => [`${value} %`, 'Корректность']}
          labelFormatter={(label) => `Сессия ${label}`}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke="#0f766e"
          strokeWidth={2}
          dot={{ r: 4, fill: '#0f766e' }}
          activeDot={{ r: 6 }}
          connectNulls
        />
      </LineChart>
    </ResponsiveContainer>
  );
}