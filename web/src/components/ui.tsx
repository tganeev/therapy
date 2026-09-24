// Мелкие переиспользуемые UI-элементы.

import type { ReactNode } from 'react';
import { formatPercent } from '../lib/format';

/** Цветовая шкала корректности: ≥80 % — хорошо, ≥50 % — внимание, ниже — плохо. */
export function scoreTone(ratio: number | null): 'good' | 'warn' | 'bad' | 'none' {
  if (ratio === null) return 'none';
  if (ratio >= 0.8) return 'good';
  if (ratio >= 0.5) return 'warn';
  return 'bad';
}

export function ScoreChip({ ratio }: { ratio: number | null }) {
  return (
    <span className={`chip chip-${scoreTone(ratio)}`}>{formatPercent(ratio)}</span>
  );
}

export function ProgressBar({
  ratio,
  label,
}: {
  ratio: number | null;
  label?: string;
}) {
  const pct = ratio === null ? 0 : Math.round(ratio * 100);
  return (
    <div className="progress" title={label}>
      <div
        className={`progress-fill tone-${scoreTone(ratio)}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  children,
}: {
  label: string;
  value?: ReactNode;
  sub?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="stat-card">
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value}
        {children}
      </div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
}: {
  title: string;
  hint?: string;
}) {
  return (
    <div className="empty-state">
      <div className="empty-title">{title}</div>
      {hint && <div className="empty-hint">{hint}</div>}
    </div>
  );
}

export function Loading() {
  return <div className="loading">Загрузка…</div>;
}

export function ErrorBox({ message }: { message: string }) {
  return <div className="error-box">{message}</div>;
}

export function StaleDot({ title }: { title: string }) {
  return (
    <span className="stale-dot" role="img" aria-label="внимание" title={title}>
      ⚠
    </span>
  );
}
