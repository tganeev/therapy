import { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatRuDate } from './duration';
import {
  timeSeries,
  vitalSeries,
  type ChartMetric,
  type TimePoint,
  type VitalPoint,
} from './chartData';
import type { PilotSession } from './types';

interface PilotHistoryChartProps {
  sessions: PilotSession[];
  metric: ChartMetric;
  onMetricChange: (metric: ChartMetric) => void;
}

export function PilotHistoryChart({ sessions, metric, onMetricChange }: PilotHistoryChartProps) {
  const timePoints = useMemo(() => timeSeries(sessions), [sessions]);
  const vitalPoints = useMemo(() => vitalSeries(sessions), [sessions]);
  const data: Array<TimePoint | VitalPoint> = metric === 'time' ? timePoints : vitalPoints;

  return (
    <div className="pilot-chart">
      <div className="pilot-chart-head">
        <label className="field">
          <span>Показатель</span>
          <select
            value={metric}
            onChange={(event) => onMetricChange(event.target.value as ChartMetric)}
          >
            <option value="time">Время</option>
            <option value="vitals">Давление и пульс</option>
          </select>
        </label>
        <p className="card-note">
          {metric === 'time'
            ? 'Сумма времени выполненных комплексов по датам.'
            : 'Средние показатели давления и пульса по датам.'}
        </p>
      </div>
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={data} margin={{ top: 10, right: 16, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(value) => String(value).slice(5)} />
          <YAxis width={44} />
          <Tooltip
            labelFormatter={(value) => formatRuDate(String(value))}
            formatter={(value, name) => [
              metric === 'time' ? `${Math.round(Number(value) / 60)} мин` : Number(value),
              name,
            ]}
          />
          <Legend />
          {metric === 'time' ? (
            <Line
              type="monotone"
              dataKey="seconds"
              name="Время, с"
              stroke="#287a55"
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls
            />
          ) : (
            <>
              <Line
                type="monotone"
                dataKey="systolic"
                name="Систолическое"
                stroke="#b4473c"
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="diastolic"
                name="Диастолическое"
                stroke="#6a6fc1"
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="pulse"
                name="Пульс"
                stroke="#d08a2d"
                strokeWidth={2}
                dot={{ r: 3 }}
                connectNulls
              />
            </>
          )}
        </LineChart>
      </ResponsiveContainer>
      {data.length === 0 && (
        <div className="empty-state">
          <div className="empty-title">Данных для графика пока нет</div>
          <div className="empty-hint">График появится после первого выполненного комплекса.</div>
        </div>
      )}
    </div>
  );
}
