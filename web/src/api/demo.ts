// Демо-режим: данные из web/src/data/demo.json (генерируются
// tools/gen_demo_data.py из golden-фикстур эталонным движком).
// Даты сдвигаются от anchor_date к «сегодня», чтобы демо не устаревало.

import type {
  AuthInfo,
  CabinetApi,
  Patient,
  PatientCreated,
  PatientDetail,
  PatientOverview,
  SessionDetail,
} from './types';
import { ApiError } from './types';
import demoData from '../data/demo.json';
import { patientOverview } from '../lib/aggregates';
import { isoDay } from '../lib/format';
import { makeProgramDetail } from '../lib/schedule';

interface DemoData {
  anchor_date: string;
  doctor: { email: string; password: string; full_name: string };
  patients: Patient[];
  sessions: SessionDetail[];
}

const data = demoData as unknown as DemoData;

/** Сдвиг дат демо-данных к сегодняшнему дню (в днях). */
const dayShift = (() => {
  const anchor = new Date(`${data.anchor_date}T00:00:00`);
  const today = new Date();
  return Math.round(
    (today.setHours(0, 0, 0, 0) - anchor.getTime()) / 86_400_000,
  );
})();

function shiftIso(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + dayShift * 86_400_000);
  return shifted.toISOString();
}

const patients: Patient[] = data.patients.map((p) => ({
  ...p,
  program: p.program
    ? { ...p.program, assigned_at: shiftIso(p.program.assigned_at).slice(0, 10) }
    : null,
}));

const sessions: SessionDetail[] = data.sessions.map((s) => ({
  ...s,
  started_at: shiftIso(s.started_at),
}));

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Назначения в демо-режиме: id пациента → текущее назначение. */
const programs = new Map<string, import('./types').ProgramDetail>();

export const demoApi: CabinetApi = {
  async login(email: string, password: string): Promise<AuthInfo> {
    await delay(350);
    const ok =
      email.trim().toLowerCase() === data.doctor.email &&
      password === data.doctor.password;
    if (!ok) {
      throw new ApiError(401, 'Неверный e-mail или пароль');
    }
    return {
      access_token: 'demo-token',
      role: 'doctor',
      full_name: data.doctor.full_name,
    };
  },

  async patients(): Promise<PatientOverview[]> {
    await delay(250);
    return patients
      .map((p) => patientOverview(p, sessions))
      .sort((a, b) => {
        const la = a.last_session?.started_at ?? '';
        const lb = b.last_session?.started_at ?? '';
        return lb.localeCompare(la);
      });
  },

  async patient(id: string): Promise<PatientDetail> {
    await delay(250);
    const patient = patients.find((p) => p.id === id);
    if (!patient) throw new ApiError(404, 'Пациент не найден');
    return {
      patient,
      sessions: sessions
        .filter((s) => s.patient_id === id)
        .sort((a, b) => b.started_at.localeCompare(a.started_at)),
    };
  },

  async session(id: string): Promise<SessionDetail> {
    await delay(250);
    const session = sessions.find((s) => s.id === id);
    if (!session) throw new ApiError(404, 'Сессия не найдена');
    return session;
  },

  /**
   * Создание пациента в демо-режиме: только в памяти текущей сессии.
   * После перезагрузки страницы список вернётся к demo.json — это ожидаемо
   * и подчёркивает, что демо не имеет хранилища.
   */
  async createPatient(input): Promise<PatientCreated> {
    await delay(300);
    const email = input.email.trim().toLowerCase();
    if (patients.some((p) => p.full_name === input.full_name && p.id === email)) {
      throw new ApiError(409, 'Пациент уже существует');
    }
    const id = `p-demo-${Date.now()}`;
    const password = Array.from({ length: 12 }, () =>
      'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'[
        Math.floor(Math.random() * 55)
      ],
    ).join('');
    const created: Patient = {
      id,
      full_name: input.full_name.trim(),
      birth_year: input.birth_year ?? 0,
      program: null,
    };
    patients.push(created);
    return {
      id,
      full_name: created.full_name,
      email,
      birth_year: input.birth_year,
      initial_password: password,
    };
  },

  /** Текущее назначение: либо созданное в сессии, либо программа пациента. */
  async program(patientId: string) {
    await delay(150);
    const saved = programs.get(patientId);
    if (saved) return saved;
    // Демо-пациенты из demo.json: программа есть в самом пациенте
    const patient = patients.find((p) => p.id === patientId);
    if (!patient?.program) throw new ApiError(404, 'Программа не назначена');
    const program = patient.program;
    return {
      assignment: {
        id: program.id,
        title: program.title,
        period_weeks: program.period_weeks,
        starts_on: program.assigned_at,
        ended_at: null,
        created_at: program.assigned_at,
      },
      templates: [],
      planned_sessions: [],
      history: [
        {
          id: program.id,
          title: program.title,
          period_weeks: program.period_weeks,
          starts_on: program.assigned_at,
          ended_at: null,
          created_at: program.assigned_at,
        },
      ],
    };
  },

  /** Назначение или переназначение программы в демо-режиме. */
  async assignProgram(patientId: string, input) {
    await delay(300);
    const previous = programs.get(patientId);
    const detail = makeProgramDetail(
      patientId,
      input,
      previous ? previous.history : [],
    );
    programs.set(patientId, detail);

    // Обновляем демо-пациента: программа видна в списке и карточке
    const patient = patients.find((p) => p.id === patientId);
    if (patient) {
      patient.program = {
        id: detail.assignment.id,
        title: detail.assignment.title,
        assigned_at: detail.assignment.starts_on,
        period_weeks: detail.assignment.period_weeks,
        exercises: input.templates.flatMap((t) =>
          t.exercises.map((e) => ({
            exercise_id: e.exercise_id,
            sessions_per_week: t.days_of_week.length,
            target_reps: e.sets * e.reps_per_set,
          })),
        ),
      };
    }
    return detail;
  },
};

/** Демо-учётка для подсказки на экране входа. */
export const demoCredentials = {
  email: data.doctor.email,
  password: data.doctor.password,
};

/** День генерации демо-данных (для отладки). */
export const demoAnchorDate = isoDay(new Date(data.anchor_date));
