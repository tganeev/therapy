// Демо-режим: данные из web/src/data/demo.json (генерируются
// tools/gen_demo_data.py из golden-фикстур эталонным движком).
// Даты сдвигаются от anchor_date к «сегодня», чтобы демо не устаревало.

import type {
  AuthInfo,
  CabinetApi,
  Patient,
  PatientDetail,
  PatientOverview,
  SessionDetail,
} from './types';
import { ApiError } from './types';
import demoData from '../data/demo.json';
import { patientOverview } from '../lib/aggregates';
import { isoDay } from '../lib/format';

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
};

/** Демо-учётка для подсказки на экране входа. */
export const demoCredentials = {
  email: data.doctor.email,
  password: data.doctor.password,
};

/** День генерации демо-данных (для отладки). */
export const demoAnchorDate = isoDay(new Date(data.anchor_date));
