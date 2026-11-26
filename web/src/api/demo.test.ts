// Контракт демо-данных: структура demo.json, которую генерирует
// tools/gen_demo_data.py, и поведение демо-адаптера.

import { describe, expect, it } from 'vitest';
import demoData from '../data/demo.json';
import { EXERCISE_IDS } from '../lib/exercises';
import { localIsoDateTime } from '../lib/format';
import {
  DEMO_PASSWORD_ALPHABET,
  demoApi,
  demoCredentials,
  generateDemoLogin,
  generateDemoPassword,
} from './demo';
import { LOGIN_PREFIXES, LOGIN_SUFFIXES } from '../lib/logins';
import type { ExerciseId, Patient, PlannedSession } from './types';

const data = demoData as unknown as {
  anchor_date: string;
  doctor: { login: string; password: string; full_name: string };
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
    expect(data.doctor.login).toBe('admin');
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

describe('generateDemoPassword', () => {
  it('всегда 12 символов из алфавита без похожих', () => {
    for (let i = 0; i < 200; i += 1) {
      const password = generateDemoPassword();
      expect(password).toHaveLength(12);
      for (const char of password) {
        expect(DEMO_PASSWORD_ALPHABET).toContain(char);
      }
    }
  });
});

describe('generateDemoLogin', () => {
  it('составляет осмысленный логин из двух слов', () => {
    for (let i = 0; i < 200; i += 1) {
      const login = generateDemoLogin();
      expect(login).toMatch(/^[a-z]{6,24}$/);
      expect(
        LOGIN_PREFIXES.some((prefix) => login.startsWith(prefix)),
      ).toBe(true);
      expect(
        LOGIN_SUFFIXES.some((suffix) => login.endsWith(suffix)),
      ).toBe(true);
    }
  });
});

describe('demoApi', () => {
  it('впускает демо-врача и отклоняет неверный пароль', async () => {
    const info = await demoApi.login(demoCredentials.login, demoCredentials.password);
    expect(info.role).toBe('doctor');
    expect(info.full_name).toBe('Администратор');
    await expect(demoApi.login(demoCredentials.login, 'wrong')).rejects.toThrow();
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

  it('создаёт пациента с указанным паролем', async () => {
    const before = (await demoApi.patients()).length;
    const created = await demoApi.createPatient({
      login: '  NEWLOGIX ',
      password: 'patient-pass',
    });
    expect(created.id).toMatch(/^p-demo-/);
    expect(created.login).toBe('newlogix'); // нормализован
    expect(created.role).toBe('patient');
    expect(created.initial_password).toBe('patient-pass');

    const after = await demoApi.patients();
    expect(after.length).toBe(before + 1);
    const found = after.find((row) => row.patient.id === created.id);
    expect(found).toBeDefined();
    expect(found!.patient.full_name).toBe('newlogix');
    expect(found!.patient.program).toBeNull();
    expect(found!.last_session).toBeNull();

    // Созданный пациент открывается и без сессий
    const detail = await demoApi.patient(created.id);
    expect(detail.sessions).toHaveLength(0);

    // И может войти с выданным паролем (раньше учётка не регистрировалась)
    const auth = await demoApi.login(
      created.login,
      created.initial_password,
      'patient',
    );
    expect(auth.role).toBe('patient');
    expect(auth.patient_id).toBe(created.id);
    expect(auth.full_name).toBe('newlogix');
  });

  it('не даёт создать пациента с логином существующей учётки', async () => {
    await expect(
      demoApi.createPatient({ login: 'ANNADEMO', password: 'patient-pass' }),
    ).rejects.toThrow('уже существует');

    // Учётка демо-пациента не «перевесилась» на нового пациента.
    const auth = await demoApi.login('annademo', 'patient123', 'patient');
    expect(auth.patient_id).toBe('p-anna');
  });

  it('suggestLogin отдаёт свободный осмысленный логин', async () => {
    const suggestion = await demoApi.suggestLogin();
    expect(suggestion.login).toMatch(/^[a-z]{6,24}$/);
  });

  it('saveSession сохраняет тренировку пациента и меняет статус занятия', async () => {
    const overview = await demoApi.patients();
    const target = overview.find((row) => row.patient.program !== null);
    expect(target).toBeDefined();
    const patientId = target!.patient.id;

    const before = await demoApi.workouts(patientId);
    const planned = before.find((workout) => workout.status !== 'done');
    // Если все занятия уже выполнены — берём любое
    const workout = planned ?? before[0];
    expect(workout).toBeDefined();

    const exercise = workout.exercises[0];
    const session = await demoApi.saveSession({
      patient_id: patientId,
      exercise_id: exercise.exercise_id,
      total_reps: 10,
      correct_reps: 8,
      duration_ms: 60_000,
    });

    expect(session.patient_id).toBe(patientId);
    expect(session.summary.total_reps).toBe(10);
    expect(session.summary.correct_reps).toBe(8);
    expect(session.summary.correct_ratio).toBeCloseTo(0.8);
    expect(session.device).toBe('web');
    // Время старта — локальное, без UTC-сдвига на предыдущий день.
    expect(session.started_at.slice(0, 10)).toBe(
      localIsoDateTime().slice(0, 10),
    );

    // Сессия попала в историю пациента
    const detail = await demoApi.patient(patientId);
    expect(detail.sessions.some((row) => row.id === session.id)).toBe(true);

    // И занятие в расписании теперь содержит эту сессию
    const after = await demoApi.workouts(patientId);
    const updated = after.find((row) => row.session_ids.includes(session.id));
    expect(updated).toBeDefined();
  });

  it('saveSession нормализует счётчики и отклоняет неизвестного пациента', async () => {
    const overview = await demoApi.patients();
    const patientId = overview[0].patient.id;

    // correct_reps больше total_reps — обрезаем до total
    const session = await demoApi.saveSession({
      patient_id: patientId,
      exercise_id: 'squat',
      total_reps: 5,
      correct_reps: 99,
      duration_ms: 1000,
    });
    expect(session.summary.correct_reps).toBe(5);
    expect(session.summary.correct_ratio).toBe(1);

    await expect(
      demoApi.saveSession({
        patient_id: 'несуществующий',
        exercise_id: 'squat',
        total_reps: 5,
        correct_reps: 5,
        duration_ms: 1000,
      }),
    ).rejects.toThrow('Пациент не найден');
  });

  it('assignProgram сохраняет в карточке все упражнения плана', async () => {
    const created = await demoApi.createPatient({
      login: 'progrlog',
      password: 'patient-pass',
    });
    const planned: PlannedSession[] = [
      {
        id: 'ps-test-1',
        date: '2026-11-02',
        order_in_day: 1,
        time_of_day: '09:00:00',
        seq_no: 1,
        note: null,
        title: 'День A',
        exercises: [
          { exercise_id: 'squat', sets: 2, reps_per_set: 10, order_in_session: 1 },
        ],
      },
      {
        id: 'ps-test-2',
        date: '2026-11-04',
        order_in_day: 1,
        time_of_day: '09:00:00',
        seq_no: 2,
        note: null,
        title: 'День B',
        exercises: [
          {
            exercise_id: 'shoulder_abduction',
            sets: 2,
            reps_per_set: 8,
            order_in_session: 1,
          },
        ],
      },
    ];

    await demoApi.assignProgram(created.id, {
      title: 'Смешанная программа',
      period_weeks: 2,
      starts_on: '2026-11-02',
      templates: [],
      planned_sessions: planned,
    });

    const detail = await demoApi.patient(created.id);
    const exercises = detail.patient.program?.exercises ?? [];
    expect(exercises.map((e) => e.exercise_id).sort()).toEqual([
      'shoulder_abduction',
      'squat',
    ]);
    expect(
      exercises.find((e) => e.exercise_id === 'squat')?.target_reps,
    ).toBe(20);
  });
});
