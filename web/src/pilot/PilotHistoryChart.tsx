import { useMemo, useState } from 'react';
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
  VITAL_FIELDS,
  type ChartMetric,
  type TimePoint,
  type VitalField,
  type VitalPoint,
} from './chartData';
import type { PilotSession, Slot } from './types';

interface PilotHistoryChartProps {
  sessions: PilotSession[];
  metric: ChartMetric;
  onMetricChange: (metric: ChartMetric) => void;
  selectedSlots: Slot[];
  onSelectedSlotsChange: (slots: Slot[]) => void;
  vitalField: VitalField;
  onVitalFieldChange: (field: VitalField) => void;
}

interface ChartTip {
  left: number;
  top: number;
  date: string;
  slot: string;
  value: number;
}

const SLOT_COLORS: Record<Slot, string> = {
  morning: 'var(--slot-morning)',
  day: 'var(--slot-day)',
  evening: 'var(--slot-evening)',
};

const VB_W = 1000;
const VB_H = 520;
const PAD = { l: 55, r: 25, t: 20, b: 100 };
const PLOT_W = VB_W - PAD.l - PAD.r;
const PLOT_H = VB_H - PAD.t - PAD.b;
const AXIS_Y = VB_H - PAD.b;
const DAY_GAP = 0.6;

function VitalSvgChart({
  rows,
  field,
  selectedSlots,
}: {
  rows: VitalPoint[];
  field: VitalField;
  selectedSlots: Slot[];
}) {
  const [tip, setTip] = useState<ChartTip | null>(null);

  const points = rows.flatMap((row, dayIndex) =>
    SLOTS.flatMap((slot, slotIndex) => {
      if (!selectedSlots.includes(slot.key)) return [];
      const value = row[vitalKey(slot.key, field)];
      if (typeof value !== 'number') return [];
      return [{
        x: PAD.l + ((dayIndex * (SLOTS.length + DAY_GAP) + slotIndex) /
          (rows.length * (SLOTS.length + DAY_GAP) - 1 - DAY_GAP)) * PLOT_W,
        y: value,
        date: row.date,
        slot: slot.title,
        color: SLOT_COLORS[slot.key],
      }];
    }),
  );

  if (points.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-title">Нет показателей для выбранных комплексов</div>
        <div className="empty-hint">Выберите хотя бы один комплекс с записанными замерами.</div>
      </div>
    );
  }

  const values = points.map((point) => point.y);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const padding = (rawMax - rawMin) * 0.15 || 1;
  const minV = Math.floor(rawMin - padding);
  const maxV = Math.ceil(rawMax + padding);
  const yOf = (value: number) => PAD.t + PLOT_H - ((value - minV) / (maxV - minV)) * PLOT_H;
  const centerOfDay = (dayIndex: number) =>
    PAD.l + ((dayIndex * (SLOTS.length + DAY_GAP) + 1) /
      (rows.length * (SLOTS.length + DAY_GAP) - 1 - DAY_GAP)) * PLOT_W;
  const maxLabels = Math.max(1, Math.floor(PLOT_W / 52));
  const stepDays = Math.max(1, Math.ceil(rows.length / maxLabels));

  return (
    <>
      <svg className="pilot-vitals-svg" viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMidYMid meet">
        <rect x={0} y={0} width={VB_W} height={VB_H} fill="var(--card)" />
        {Array.from({ length: 6 }, (_, index) => {
          const value = minV + ((maxV - minV) * index) / 5;
          const y = yOf(value);
          return (
            <g key={index}>
              <line x1={PAD.l} x2={VB_W - PAD.r} y1={y} y2={y} stroke="var(--border)" strokeWidth={1} />
              <text x={PAD.l - 10} y={y + 4} textAnchor="end" fontSize={12} fill="var(--muted)">
                {Math.round(value)}
              </text>
            </g>
          );
        })}
        {rows.map((_, dayIndex) => (
          <line
            key={dayIndex}
            x1={centerOfDay(dayIndex)}
            x2={centerOfDay(dayIndex)}
            y1={PAD.t}
            y2={AXIS_Y}
            stroke="var(--border)"
            strokeWidth={1}
            strokeDasharray="3 4"
          />
        ))}
        <polyline
          points={points.map((point) => `${point.x},${yOf(point.y)}`).join(' ')}
          fill="none"
          stroke="var(--chart-line)"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((point, index) => (
          <g key={`${point.date}-${point.slot}-${index}`}>
            <circle
              cx={point.x}
              cy={yOf(point.y)}
              r={5}
              fill={point.color}
              stroke="var(--card)"
              strokeWidth={1.5}
            />
            <circle
              cx={point.x}
              cy={yOf(point.y)}
              r={12}
              fill="transparent"
              style={{ cursor: 'pointer' }}
              onMouseMove={(event) => setTip({
                left: event.clientX + 12,
                top: event.clientY - 10,
                date: point.date,
                slot: point.slot,
                value: point.y,
              })}
              onMouseLeave={() => setTip(null)}
            />
          </g>
        ))}
        <line x1={PAD.l} x2={VB_W - PAD.r} y1={AXIS_Y} y2={AXIS_Y} stroke="var(--border-strong)" strokeWidth={1} />
        {rows.map((row, dayIndex) =>
          SLOTS.map((slot, slotIndex) => (
            <text
              key={`${row.date}-${slot.key}`}
              x={PAD.l + ((dayIndex * (SLOTS.length + DAY_GAP) + slotIndex) /
                (rows.length * (SLOTS.length + DAY_GAP) - 1 - DAY_GAP)) * PLOT_W}
              y={AXIS_Y + 18}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={11}
              fill="var(--muted)"
              opacity={selectedSlots.includes(slot.key) ? 1 : 0.35}
            >
              {slot.short}
            </text>
          )),
        )}
        {rows.map((row, dayIndex) => {
          if (dayIndex % stepDays !== 0) return null;
          const [, month, day] = row.date.split('-');
          return (
            <g key={`date-${row.date}`}>
              <line
                x1={centerOfDay(dayIndex)}
                x2={centerOfDay(dayIndex)}
                y1={AXIS_Y}
                y2={AXIS_Y + 5}
                stroke="var(--muted)"
                strokeWidth={1}
              />
              <text
                x={centerOfDay(dayIndex)}
                y={AXIS_Y + 44}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={13}
                fontWeight={700}
                fill="var(--text)"
              >
                {`${day}.${month}`}
              </text>
            </g>
          );
        })}
        <text
          x={PAD.l + PLOT_W / 2}
          y={VB_H - 14}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={11}
          fill="var(--muted)"
        >
          дата / время суток (У–утро, Д–день, В–вечер)
        </text>
      </svg>
      {tip && (
        <div className="pilot-chart-tooltip" style={{ left: tip.left, top: tip.top }}>
          <b>{formatRuDate(tip.date)}</b> · {tip.slot}
          <br />
          Значение: <b>{tip.value}</b>
        </div>
      )}
    </>
  );
}

export function PilotHistoryChart({
  sessions,
  metric,
  onMetricChange,
  selectedSlots,
  onSelectedSlotsChange,
  vitalField,
  onVitalFieldChange,
}: PilotHistoryChartProps) {
  const timePoints = useMemo(() => timeSeries(sessions), [sessions]);
  const vitalPoints = useMemo(() => vitalSeries(sessions), [sessions]);
  const data: TimePoint[] = timePoints;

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
          <>
            <label className="field">
              <span>Значение</span>
              <select
                value={vitalField}
                onChange={(event) => onVitalFieldChange(event.target.value as VitalField)}
              >
                {VITAL_FIELDS.map((field) => (
                  <option key={field.key} value={field.key}>{field.label}</option>
                ))}
              </select>
            </label>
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
          </>
        )}
        <p className="card-note">
          {metric === 'time'
            ? 'Сумма времени выполненных комплексов по датам.'
            : 'Одна кривая проходит по утрам, дням и вечерам выбранных дат.'}
        </p>
      </div>
      {metric === 'time' ? (
        <ResponsiveContainer width="100%" height={320}>
          <LineChart data={data} margin={{ top: 10, right: 16, bottom: 8, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tickFormatter={(value) => String(value).slice(5)} />
            <YAxis width={44} />
            <Tooltip
              labelFormatter={(value) => formatRuDate(String(value))}
              formatter={(value) => [`${Math.round(Number(value) / 60)} мин`, 'Время']}
            />
            <Legend />
            <Line
              type="monotone"
              dataKey="seconds"
              name="Время, с"
              stroke="var(--chart-time)"
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <>
          <VitalSvgChart rows={vitalPoints} field={vitalField} selectedSlots={selectedSlots} />
          <div className="pilot-vitals-legend">
            {SLOTS.map(({ key, title }) => (
              <span key={key}>
                <i style={{ background: SLOT_COLORS[key] }} />
                {title}
              </span>
            ))}
          </div>
        </>
      )}
      {metric === 'time' && data.length === 0 && (
        <div className="empty-state">
          <div className="empty-title">Данных для графика пока нет</div>
          <div className="empty-hint">График появится после первого выполненного комплекса.</div>
        </div>
      )}
    </div>
  );
}
