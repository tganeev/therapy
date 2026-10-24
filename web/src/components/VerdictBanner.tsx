// Плашка-вердикт в обзоре пациента (улучшение «Обзор перегружен»):
// врач за 2 секунды видит, растёт динамика, стоит на месте или падает.

import type { Verdict } from '../lib/insights';

const TONE: Record<Verdict['trend'], { cls: string; icon: string }> = {
  improving: { cls: 'verdict--good', icon: '↗' },
  stable: { cls: 'verdict--neutral', icon: '→' },
  declining: { cls: 'verdict--bad', icon: '↘' },
  unknown: { cls: 'verdict--neutral', icon: '·' },
};

export function VerdictBanner({ verdict }: { verdict: Verdict }) {
  const tone = TONE[verdict.trend];
  return (
    <div className={`verdict ${tone.cls}`}>
      <span className="verdict-icon" aria-hidden="true">
        {tone.icon}
      </span>
      <span className="verdict-body">
        <span className="verdict-text">{verdict.text}</span>
        <span className="verdict-detail">{verdict.detail}</span>
      </span>
    </div>
  );
}
