// Панель «Требует внимания» (форма 4, улучшение): сводка проблем по списку
// пациентов. Клик по чипу включает фильтр по этому сигналу.

import type { PatientOverview } from '../api/types';
import type { AttentionKind } from '../lib/attention';
import {
  ATTENTION_LABEL,
  ATTENTION_TONE,
  attentionCount,
  attentionSummary,
} from '../lib/attention';
import { isoDay } from '../lib/format';

export function AttentionPanel({
  rows,
  activeKinds,
  onlyAttention,
  onToggleKind,
  onToggleAttention,
}: {
  rows: PatientOverview[];
  activeKinds: AttentionKind[];
  onlyAttention: boolean;
  onToggleKind: (kind: AttentionKind) => void;
  onToggleAttention: () => void;
}) {
  const today = isoDay(new Date());
  const summary = attentionSummary(rows, today);
  const total = attentionCount(rows, today);

  if (total === 0) return null;

  // «Нет занятий» тоже показываем чипом: иначе у пациента с программой,
  // но без единой сессии, панель оставалась с пустым списком чипов.
  const kinds: AttentionKind[] = [
    'no-program',
    'no-sessions',
    'stale',
    'low-correct',
    'declining',
  ];
  const visible = kinds.filter((kind) => summary[kind] > 0);

  return (
    <div className="card attention-card">
      <div className="attention-head">
        <h2>Требует внимания</h2>
        <button
          type="button"
          className={`attention-toggle${onlyAttention ? ' attention-toggle--on' : ''}`}
          onClick={onToggleAttention}
          aria-pressed={onlyAttention}
        >
          {onlyAttention ? 'Показаны только эти' : `Показать (${total})`}
        </button>
      </div>
      <div className="attention-chips">
        {visible.map((kind) => {
          const active = activeKinds.includes(kind);
          return (
            <button
              key={kind}
              type="button"
              className={`attention-chip attention-chip--${ATTENTION_TONE[kind]}${active ? ' attention-chip--active' : ''}`}
              onClick={() => onToggleKind(kind)}
              aria-pressed={active}
              title={`Показать пациентов: ${ATTENTION_LABEL[kind]}`}
            >
              <span className="attention-chip-count">{summary[kind]}</span>
              <span className="attention-chip-label">
                {ATTENTION_LABEL[kind]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
