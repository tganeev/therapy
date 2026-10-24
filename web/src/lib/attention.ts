// «Требует внимания»: сигналы по пациенту, сводка и фильтрация списка.
// Чистые функции — покрыты тестами, используются в PatientsPage.

import type { PatientOverview } from '../api/types';
import { daysBetween, isoDay } from './format';

/** Порог «давно не занимался». */
export const STALE_DAYS = 7;
/** Минимум сессий, чтобы судить о корректности. */
export const MIN_SESSIONS_FOR_RATIO = 3;
/** Ниже этого уровня корректность считается проблемной. */
export const LOW_CORRECT_THRESHOLD = 0.5;
/** Падение относительно средней, при котором стоит обратить внимание. */
export const DECLINE_DELTA = 0.2;

export type AttentionKind =
  | 'no-program'
  | 'no-sessions'
  | 'stale'
  | 'low-correct'
  | 'declining';

export interface AttentionSignal {
  kind: AttentionKind;
  /** Короткая подпись для чипа. */
  label: string;
  /** Пояснение для подсказки. */
  detail: string;
}

/** Порядок вывода в интерфейсе: сначала «нет данных», потом проблемы. */
const KIND_ORDER: AttentionKind[] = [
  'no-program',
  'no-sessions',
  'stale',
  'low-correct',
  'declining',
];

/**
 * Сигналы внимания по одному пациенту.
 * Возвращает пустой массив, если всё в порядке.
 */
export function attentionSignals(
  row: PatientOverview,
  today: string = isoDay(new Date()),
): AttentionSignal[] {
  const signals: AttentionSignal[] = [];
  const { patient, last_session, totals } = row;

  if (!patient.program) {
    signals.push({
      kind: 'no-program',
      label: 'Без программы',
      detail: 'Пациенту не назначена программа занятий',
    });
  }

  if (totals.sessions === 0) {
    signals.push({
      kind: 'no-sessions',
      label: 'Нет занятий',
      detail: 'Пациент ещё не выполнил ни одной сессии',
    });
  } else if (last_session && patient.program) {
    const days = daysBetween(last_session.started_at, today);
    if (days > STALE_DAYS) {
      signals.push({
        kind: 'stale',
        label: `Нет занятий ${days} дн.`,
        detail: `Последняя сессия была ${days} дней назад (порог — ${STALE_DAYS})`,
      });
    }
  }

  if (
    totals.sessions >= MIN_SESSIONS_FOR_RATIO &&
    totals.correct_ratio !== null &&
    totals.correct_ratio < LOW_CORRECT_THRESHOLD
  ) {
    signals.push({
      kind: 'low-correct',
      label: 'Низкая корректность',
      detail: `Корректность ${Math.round(totals.correct_ratio * 100)} % — ниже ${LOW_CORRECT_THRESHOLD * 100} %`,
    });
  }

  if (
    last_session &&
    totals.correct_ratio !== null &&
    last_session.summary.correct_ratio !== null &&
    totals.correct_ratio - last_session.summary.correct_ratio >= DECLINE_DELTA
  ) {
    const delta = Math.round(
      (totals.correct_ratio - last_session.summary.correct_ratio) * 100,
    );
    signals.push({
      kind: 'declining',
      label: 'Падение корректности',
      detail: `Последняя сессия хуже средней на ${delta} п.п.`,
    });
  }

  return signals.sort(
    (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind),
  );
}

/** Счётчики по типам сигналов (для чипов-фильтров). */
export function attentionSummary(
  rows: PatientOverview[],
  today: string = isoDay(new Date()),
): Record<AttentionKind, number> {
  const summary: Record<AttentionKind, number> = {
    'no-program': 0,
    'no-sessions': 0,
    stale: 0,
    'low-correct': 0,
    declining: 0,
  };
  for (const row of rows) {
    for (const signal of attentionSignals(row, today)) {
      summary[signal.kind] += 1;
    }
  }
  return summary;
}

/** Сколько пациентов имеют хотя бы один сигнал. */
export function attentionCount(
  rows: PatientOverview[],
  today: string = isoDay(new Date()),
): number {
  return rows.filter((row) => attentionSignals(row, today).length > 0).length;
}

export interface PatientFilter {
  /** Поиск по ФИО и ID (регистронезависимо). */
  query?: string;
  /** Показать только пациентов с этими сигналами (ИЛИ между типами). */
  kinds?: AttentionKind[];
  /** Только пациенты с хотя бы одним сигналом. */
  onlyAttention?: boolean;
}

/** Фильтрация списка пациентов: поиск + сигналы внимания. */
export function filterPatients(
  rows: PatientOverview[],
  filter: PatientFilter,
  today: string = isoDay(new Date()),
): PatientOverview[] {
  const query = filter.query?.trim().toLowerCase() ?? '';
  const kinds = filter.kinds ?? [];

  return rows.filter((row) => {
    if (query) {
      const haystack = `${row.patient.full_name} ${row.patient.id}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (!filter.onlyAttention && kinds.length === 0) return true;

    const signals = attentionSignals(row, today);
    if (filter.onlyAttention && signals.length === 0) return false;
    if (kinds.length > 0 && !signals.some((s) => kinds.includes(s.kind))) {
      return false;
    }
    return true;
  });
}

/** Подпись типа сигнала для интерфейса. */
export const ATTENTION_LABEL: Record<AttentionKind, string> = {
  'no-program': 'Без программы',
  'no-sessions': 'Нет занятий',
  stale: 'Давно не занимались',
  'low-correct': 'Низкая корректность',
  declining: 'Падение корректности',
};

/** Тональность сигнала для чипа. */
export const ATTENTION_TONE: Record<AttentionKind, 'warn' | 'bad'> = {
  'no-program': 'warn',
  'no-sessions': 'warn',
  stale: 'warn',
  'low-correct': 'bad',
  declining: 'bad',
};
