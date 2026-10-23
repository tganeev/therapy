// Плитки статистики (форма 6, 9, 10) — с иконкой и цветовой индикацией.

import type { ReactNode } from 'react';

export type TileTone = 'neutral' | 'good' | 'warn' | 'bad';

const TONE_ICON: Record<TileTone, string> = {
  neutral: '',
  good: '🟢',
  warn: '🟡',
  bad: '🔴',
};

/** Одна плитка: иконка/подпись/значение/подпись-сноска. */
export function StatTile({
  icon,
  label,
  value,
  sub,
  tone = 'neutral',
  children,
}: {
  icon?: string;
  label: string;
  /** Основное значение; можно не указывать, если оно передано в children. */
  value?: ReactNode;
  sub?: ReactNode;
  tone?: TileTone;
  children?: ReactNode;
}) {
  return (
    <div className={`stat-tile stat-tile--${tone}`}>
      <div className="stat-tile-label">
        {icon && (
          <span className="stat-tile-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        {label}
      </div>
      <div className={`stat-tile-value${tone !== 'neutral' ? ' stat-tile-value--tone' : ''}`}>
        {TONE_ICON[tone] && (
          <span className="stat-tile-dot" aria-hidden="true">
            {TONE_ICON[tone]}
          </span>
        )}
        {value}
        {children}
      </div>
      {sub && <div className="stat-tile-sub">{sub}</div>}
    </div>
  );
}

/** Сетка плиток (2–4 колонки, адаптивно). */
export function TileGrid({ children }: { children: ReactNode }) {
  return <div className="tile-grid">{children}</div>;
}