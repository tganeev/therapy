// Демо-режим: данные из web/src/data/demo.json (генерируются
// tools/gen_demo_data.py из golden-фикстур эталонным движком).
// Даты сдвигаются от anchor_date к «сегодня», чтобы демо не устаревало.
// Всё, что создаётся в интерфейсе, живёт только в памяти текущей сессии.

import type {
  AuthInfo,
  CabinetApi,
  MedicalCard,
  Patient,
  PatientCreated,
  PatientDetail,
  PatientFeedback,
  PatientOverview,
  ProgramDetail,
  SessionDetail,
  WorkoutView,
} from './types';
import { ApiError } from './types';
import demoData from '../data/demo.json';
import { patientOverview } from '../lib/aggregates';
import { isoDay, parseDate } from '../lib/format';
import { makeProgramDetail } from '../lib/schedule';
import { planFromProgram, buildWorkouts } from '../lib/workouts';
import {
  emptyMedicalCard,
  seedMedicalCard,
} from '../data/patients-extra';
import { mergeMedicalCard, normalizeMedicalCard } from '../lib/medical';
import { findPatientAccount } from '../data/patient-accounts';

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

/**
 * Сдвиг ISO-строки на dayShift дней. Исходные значения в demo.json —
 * локальные «наивные» времена, поэтому и результат возвращаем локальным
 * (без `Z`), чтобы не уехать на день при разборе.
 */
function shiftIso(iso: string): string {
  const shifted = new Date(parseDate(iso).getTime() + dayShift * 86_400_000);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, '0');
  const d = String(shifted.getDate()).padStart(2, '0');
  const hh = String(shifted.getHours()).padStart(2, '0');
  const mm = String(shifted.getMinutes()).padStart(2, '0');
  const ss = String(shifted.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}:${ss}`;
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

/** E-mail созданных в сессии пациентов (для проверки дубликата). */
const createdEmails = new Set<string>();

/** Назначения в демо-режиме: id пациента → текущее назначение. */
const programs = new Map<string, ProgramDetail>();

/** Медкарты: id пациента → карта (правится в памяти сессии). */
const medicalCards = new Map<string, MedicalCard>();

/** Отзывы пациентов: id сессии → отзыв. */
const feedbacks = new Map<string, PatientFeedback>();

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Программа пациента: сохранённая в сессии или синтетическая из program. */
function programFor(patientId: string): ProgramDetail | null {
  const saved = programs.get(patientId);
  if (saved) return saved;
  const patient = patients.find((p) => p.id === patientId);
  if (!patient?.program) return null;
  const program = patient.program;
  const planned = planFromProgram(patient);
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
    planned_sessions: planned,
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
}

/** План занятий пациента (для расписаний и выполнения). */
function plannedFor(patientId: string): ProgramDetail['planned_sessions'] {
  const program = programFor(patientId);
  if (program) return program.planned_sessions;
  const patient = patients.find((p) => p.id === patientId);
  return patient ? planFromProgram(patient) : [];
}

export const demoApi: CabinetApi = {
  async login(email, password, role = 'doctor'): Promise<AuthInfo> {
    await delay(350);
    if (role === 'patient') {
      const account = findPatientAccount(email, password);
      if (!account) throw new ApiError(401, 'Неверный e-mail или пароль');
      const patient = patients.find((p) => p.id === account.patient_id);
      if (!patient) throw new ApiError(401, 'Пациент не найден');
      return {
        access_token: `demo-patient-${account.patient_id}`,
        role: 'patient',
        full_name: patient.full_name,
        patient_id: account.patient_id,
      };
    }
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
    return { ...session, feedback: feedbacks.get(id) ?? session.feedback ?? null };
  },

  /**
   * Создание пациента в демо-режиме: только в памяти текущей сессии.
   * После перезагрузки страницы список вернётся к demo.json — это ожидаемо.
   */
  async createPatient(input): Promise<PatientCreated> {
    await delay(300);
    const email = input.email.trim().toLowerCase();
    if (createdEmails.has(email)) {
      throw new ApiError(409, 'Пациент с таким e-mail уже существует');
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
    createdEmails.add(email);
    return {
      id,
      full_name: created.full_name,
      email,
      birth_year: input.birth_year,
      initial_password: password,
    };
  },

  /** Текущее назначение: созданное в сессии или выведенное из программы. */
  async program(patientId: string) {
    await delay(150);
    const program = programFor(patientId);
    if (!program) throw new ApiError(404, 'Программа не назначена');
    return program;
  },

  /** Назначение или переназначение программы в демо-режиме. */
  async assignProgram(patientId: string, input) {
    await delay(300);
    const previous = programs.get(patientId);
    const detail = makeProgramDetail(
      patientId,
      input,
      previous ? previous.history : programFor(patientId)?.history ?? [],
    );
    programs.set(patientId, detail);

    // Программа видна в списке и карточке пациента.
    const patient = patients.find((p) => p.id === patientId);
    if (patient) {
      patient.program = {
        id: detail.assignment.id,
        title: detail.assignment.title,
        assigned_at: detail.assignment.starts_on,
        period_weeks: detail.assignment.period_weeks,
        exercises: (detail.planned_sessions[0]?.exercises ?? []).map((e) => ({
          exercise_id: e.exercise_id,
          sessions_per_week:
            new Set(
              detail.planned_sessions.map((s) => s.date),
            ).size > 0
              ? Math.max(
                  1,
                  Math.round(
                    detail.planned_sessions.length /
                      Math.max(1, detail.assignment.period_weeks),
                  ),
                )
              : 3,
          target_reps: e.sets * e.reps_per_set,
        })),
      };
    }
    return detail;
  },

  async workouts(patientId: string): Promise<WorkoutView[]> {
    await delay(200);
    const patient = patients.find((p) => p.id === patientId);
    if (!patient) throw new ApiError(404, 'Пациент не найден');
    const ownSessions = sessions.filter((s) => s.patient_id === patientId);
    return buildWorkouts(plannedFor(patientId), ownSessions);
  },

  async medicalCard(patientId: string): Promise<MedicalCard> {
    await delay(150);
    const stored = medicalCards.get(patientId);
    if (stored) return { ...stored, goals: stored.goals.map((g) => ({ ...g })) };
    const seeded = seedMedicalCard(patientId);
    medicalCards.set(patientId, seeded);
    return { ...seeded, goals: seeded.goals.map((g) => ({ ...g })) };
  },

  async updateMedicalCard(patientId, patch): Promise<MedicalCard> {
    await delay(200);
    const base = medicalCards.get(patientId) ?? seedMedicalCard(patientId);
    const merged = normalizeMedicalCard(mergeMedicalCard(base, patch));
    medicalCards.set(patientId, merged);
    return { ...merged, goals: merged.goals.map((g) => ({ ...g })) };
  },

  async sessionFeedback(sessionId: string): Promise<PatientFeedback | null> {
    await delay(120);
    return feedbacks.get(sessionId) ?? null;
  },

  async saveFeedback(sessionId, feedback): Promise<PatientFeedback> {
    await delay(200);
    const session = sessions.find((s) => s.id === sessionId);
    if (!session) throw new ApiError(404, 'Сессия не найдена');
    const saved: PatientFeedback = {
      wellbeing: feedback.wellbeing,
      comment: feedback.comment.trim(),
      created_at: feedback.created_at ?? isoDay(new Date()),
    };
    feedbacks.set(sessionId, saved);
    session.feedback = saved;
    return saved;
  },
};

/** Демо-учётка врача для подсказки на экране входа. */
export const demoCredentials = {
  email: data.doctor.email,
  password: data.doctor.password,
};

/** День генерации демо-данных (для отладки). */
export const demoAnchorDate = isoDay(new Date(data.anchor_date));

/** Пустая медкарта для нового пациента (реэкспорт для удобства). */
export { emptyMedicalCard };