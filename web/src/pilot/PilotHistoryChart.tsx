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
import { SLOTS } from './programSettings';
import {
  timeSeries,
  vitalKey,
  vitalSeries,
  type ChartMetric,
  type TimePoint,
  type VitalPoint,
} from './chartData';
import type { PilotSession, Slot } from './types';

interface PilotHistoryChartProps {
  sessions: PilotSession[];
  metric: ChartMetric;
  onMetricChange: (metric: ChartMetric) => void;
  selectedSlots: Slot[];
  onSelectedSlotsChange: (slots: Slot[]) => void;
}

const VITAL_LINES = [
  { field: 'systolic', label: 'Систолическое', color: 'var(--chart-systolic)' },
  { field: 'diastolic', label: 'Диастолическое', color: 'var(--chart-diastolic)' },
  { field: 'pulse', label: 'Пульс', color: 'var(--chart-pulse)' },
] as const;

export function PilotHistoryChart({
  sessions,
  metric,
  onMetricChange,
  selectedSlots,
  onSelectedSlotsChange,
}: PilotHistoryChartProps) {
  const timePoints = useMemo(() => timeSeries(sessions), [sessions]);
  const vitalPoints = useMemo(() => vitalSeries(sessions), [sessions]);
  const data: Array<TimePoint | VitalPoint> = metric === 'time' ? timePoints : vitalPoints;

  function toggleSlot(slot: Slot) {
    onSelectedSlotsChange(
      selectedSlots.includes(slot)
        ? selectedSlots.filter((item) => item !== slot)
        : [...selectedSlots, slot],
    );
  }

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
        {metric === 'vitals' && (
          <div className="pilot-slot-filters">
            {SLOTS.map(({ key, title }) => (
              <label className="pilot-slot-filter" key={key}>
                <span>{title}</span>
                <input
                  type="checkbox"
                  checked={selectedSlots.includes(key)}
                  onChange={() => toggleSlot(key)}
                />
              </label>
            ))}
          </div>
        )}
        <p className="card-note">
          {metric === 'time'
            ? 'Сумма времени выполненных комплексов по датам.'
            : 'Показатели давления и пульса по датам и комплексам.'}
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
              stroke="var(--chart-time)"
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls
            />
          ) : (
            SLOTS.filter(({ key }) => selectedSlots.includes(key)).flatMap(({ key, title }) =>
              VITAL_LINES.map((line) => (
                <Line
                  key={`${key}-${line.field}`}
                  type="monotone"
                  dataKey={vitalKey(key, line.field)}
                  name={`${title} · ${line.label}`}
                  stroke={line.color}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
              )),
            )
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
