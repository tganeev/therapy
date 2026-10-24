import { describe, expect, it } from 'vitest';
import type { PatientOverview } from '../api/types';
import {
  attentionCount,
  attentionSignals,
  attentionSummary,
  filterPatients,
  LOW_CORRECT_THRESHOLD,
  STALE_DAYS,
} from './attention';

const TODAY = '2026-10-24';

function overview(overrides: Partial<PatientOverview> = {}): PatientOverview {
  return {
    patient: {
      id: 'p1',
      full_name: 'Иванова Анна Сергеевна',
      birth_year: 1992,
      program: {
        id: 'prg',
        title: 'Реабилитация',
        assigned_at: '2026-10-01',
        period_weeks: 4,
        exercises: [
          { exercise_id: 'squat', sessions_per_week: 3, target_reps: 10 },
        ],
      },
    },
    last_session: {
      id: 's1',
      patient_id: 'p1',
      exercise_id: 'squat',
      started_at: '2026-10-23T10:00:00',
      device: 'android',
      summary: {
        exercise_id: 'squat',
        total_reps: 10,
        correct_reps: 9,
        correct_ratio: 0.9,
        rom: {},
        technique_counts: {},
        tracking_lost_count: 0,
        tracked_ratio: 1,
        duration_ms: 60_000,
        summary_state: 'completed',
      },
    },
    totals: {
      sessions: 5,
      total_reps: 50,
      correct_reps: 45,
      correct_ratio: 0.9,
      avg_tracked_ratio: 1,
    },
    program_completion: 0.8,
    ...overrides,
  };
}

describe('attentionSignals', () => {
  it('у здорового пациента сигналов нет', () => {
    expect(attentionSignals(overview(), TODAY)).toEqual([]);
  });

  it('нет программы', () => {
    const row = overview();
    row.patient = { ...row.patient, program: null };
    const signals = attentionSignals(row, TODAY);
    expect(signals.map((s) => s.kind)).toContain('no-program');
  });

  it('нет ни одной сессии', () => {
    const row = overview({
      last_session: null,
      totals: {
        sessions: 0,
        total_reps: 0,
        correct_reps: 0,
        correct_ratio: null,
        avg_tracked_ratio: null,
      },
    });
    const kinds = attentionSignals(row, TODAY).map((s) => s.kind);
    expect(kinds).toContain('no-sessions');
  });

  it('давно не занимался (больше порога)', () => {
    const row = overview();
    row.last_session = {
      ...row.last_session!,
      started_at: '2026-10-10T10:00:00',
    };
    const signals = attentionSignals(row, TODAY);
    const stale = signals.find((s) => s.kind === 'stale');
    expect(stale).toBeDefined();
    expect(stale!.detail).toContain(String(STALE_DAYS));
  });

  it('в пределах порога — сигнала нет', () => {
    const row = overview();
    row.last_session = {
      ...row.last_session!,
      started_at: '2026-10-20T10:00:00',
    };
    const kinds = attentionSignals(row, TODAY).map((s) => s.kind);
    expect(kinds).not.toContain('stale');
  });

  it('низкая корректность при достаточном числе сессий', () => {
    const row = overview();
    row.totals = { ...row.totals, correct_ratio: 0.35 };
    row.last_session = {
      ...row.last_session!,
      summary: { ...row.last_session!.summary, correct_ratio: 0.35 },
    };
    const kinds = attentionSignals(row, TODAY).map((s) => s.kind);
    expect(kinds).toContain('low-correct');
    expect(0.35).toBeLessThan(LOW_CORRECT_THRESHOLD);
  });

  it('падение корректности относительно средней', () => {
    const row = overview();
    row.totals = { ...row.totals, correct_ratio: 0.9 };
    row.last_session = {
      ...row.last_session!,
      summary: { ...row.last_session!.summary, correct_ratio: 0.5 },
    };
    const kinds = attentionSignals(row, TODAY).map((s) => s.kind);
    expect(kinds).toContain('declining');
  });
});

describe('attentionSummary / attentionCount', () => {
  it('считает пациентов с сигналами', () => {
    const healthy = overview();
    const noProgram = overview();
    noProgram.patient = { ...noProgram.patient, program: null };

    expect(attentionCount([healthy, noProgram], TODAY)).toBe(1);
    const summary = attentionSummary([healthy, noProgram], TODAY);
    expect(summary['no-program']).toBe(1);
    expect(summary.stale).toBe(0);
  });
});

describe('filterPatients', () => {
  const anna = overview();
  const noProgram = overview({
    patient: {
      id: 'p2',
      full_name: 'Петров Дмитрий',
      birth_year: 1985,
      program: null,
    },
  });

  it('поиск по ФИО без учёта регистра', () => {
    expect(filterPatients([anna, noProgram], { query: 'петров' })).toHaveLength(1);
    expect(filterPatients([anna, noProgram], { query: 'ПЕТРОВ' })).toHaveLength(1);
  });

  it('поиск по ID', () => {
    const found = filterPatients([anna, noProgram], { query: 'p2' });
    expect(found).toHaveLength(1);
    expect(found[0].patient.id).toBe('p2');
  });

  it('фильтр по сигналу', () => {
    const found = filterPatients(
      [anna, noProgram],
      { kinds: ['no-program'] },
      TODAY,
    );
    expect(found).toHaveLength(1);
    expect(found[0].patient.id).toBe('p2');
  });

  it('onlyAttention оставляет только проблемных', () => {
    const found = filterPatients([anna, noProgram], { onlyAttention: true }, TODAY);
    expect(found).toHaveLength(1);
    expect(found[0].patient.id).toBe('p2');
  });

  it('пустой фильтр возвращает всех', () => {
    expect(filterPatients([anna, noProgram], {})).toHaveLength(2);
  });

  it('нет совпадений — пустой массив', () => {
    expect(filterPatients([anna, noProgram], { query: 'несуществующий' })).toEqual(
      [],
    );
  });
});
