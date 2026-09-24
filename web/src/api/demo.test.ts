// Контракт демо-данных: структура demo.json, которую генерирует
// tools/gen_demo_data.py, и поведение демо-адаптера.

import { describe, expect, it } from 'vitest';
import demoData from '../data/demo.json';
import { EXERCISE_IDS } from '../lib/exercises';
import { demoApi, demoCredentials } from './demo';
import type { ExerciseId, Patient } from './types';

const data = demoData as unknown as {
  anchor_date: string;
  doctor: { email: string; password: string; full_name: string };
  patients: Patient[];
  sessions: {
    id: string;
    patient_id: string;
    exercise_id: ExerciseId;
    started_at: string;
    device: string;
    summary: {
      exercise_id: string;
      total_reps: number;
      correct_reps: number;
      correct_ratio: number | null;
      rom: Record<string, number[]>;
      technique_counts: Record<string, number>;
      tracking_lost_count: number;
      tracked_ratio: number;
      duration_ms: number;
      summary_state: string;
    };
    reps: unknown[];
    technique_events: { prompt_key: string }[];
  }[];
};

describe('demo.json', () => {
  it('структура и объём', () => {
    expect(data.anchor_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.patients.length).toBeGreaterThanOrEqual(4);
    expect(data.sessions.length).toBeGreaterThanOrEqual(20);
    expect(data.doctor.email).toContain('@');
  });

  it('ссылочная целостность сессий', () => {
    const ids = new Set(data.patients.map((p) => p.id));
    for (const session of data.sessions) {
      expect(ids.has(session.patient_id)).toBe(true);
      expect(EXERCISE_IDS).toContain(session.exercise_id);
      expect(Number.isNaN(new Date(session.started_at).getTime())).toBe(false);
    }
  });

  it('число повторов совпадает со сводкой', () => {
    for (const session of data.sessions) {
      expect(session.reps.length).toBe(session.summary.total_reps);
      const correct = session.summary.correct_reps;
      expect(correct).toBeLessThanOrEqual(session.summary.total_reps);
      // значения ROM — по одному на каждый повтор
      for (const values of Object.values(session.summary.rom)) {
        expect(values.length).toBe(session.summary.total_reps);
      }
    }
  });

  it('счётчики техники совпадают с событиями', () => {
    for (const session of data.sessions) {
      const summed = Object.values(session.summary.technique_counts).reduce(
        (a, b) => a + b,
        0,
      );
      expect(summed).toBe(session.technique_events.length);
    }
  });
});

describe('demoApi', () => {
  it('впускает демо-врача и отклоняет неверный пароль', async () => {
    const info = await demoApi.login(demoCredentials.email, demoCredentials.password);
    expect(info.role).toBe('doctor');
    expect(info.full_name.length).toBeGreaterThan(3);
    await expect(demoApi.login(demoCredentials.email, 'wrong')).rejects.toThrow();
  });

  it('отдаёт список пациентов и детали', async () => {
    const patients = await demoApi.patients();
    expect(patients.length).toBeGreaterThanOrEqual(4);
    const withSessions = patients.find((p) => p.last_session !== null)!;
    const detail = await demoApi.patient(withSessions.patient.id);
    expect(detail.sessions.length).toBeGreaterThan(0);
    const session = await demoApi.session(detail.sessions[0].id);
    expect(session.reps.length).toBe(session.summary.total_reps);
    expect(session.started_at).toBeTruthy();
  });

  it('выполняется пациент без сессий (empty state)', async () => {
    const patients = await demoApi.patients();
    const empty = patients.find((p) => p.last_session === null);
    expect(empty).toBeDefined();
    const detail = await demoApi.patient(empty!.patient.id);
    expect(detail.sessions).toHaveLength(0);
  });
});
