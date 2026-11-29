// Демо-режим: данные из web/src/data/demo.json (генерируются
// tools/gen_demo_data.py из golden-фикстур эталонным движком).
// Даты сдвигаются от anchor_date к «сегодня», чтобы демо не устаревало.
// Всё, что создаётся в интерфейсе, живёт только в памяти текущей сессии.

import type {
  AppSettings,
  AuthInfo,
  CabinetApi,
  MedicalCard,
  Patient,
  PatientCreated,
  PatientDetail,
  PatientFeedback,
  PatientOverview,
  ProgramDetail,
  ProgramExercise,
  SessionDetail,
  WorkoutView,
} from './types';
import { ApiError } from './types';
import demoData from '../data/demo.json';
import { patientOverview } from '../lib/aggregates';
import { isoDay, localIsoDateTime, parseDate } from '../lib/format';
import { makeProgramDetail } from '../lib/schedule';
import { planFromProgram, buildWorkouts } from '../lib/workouts';
import { generateMeaningfulLogin } from '../lib/logins';
import {
  emptyMedicalCard,
  seedMedicalCard,
} from '../data/patients-extra';
import { mergeMedicalCard, normalizeMedicalCard } from '../lib/medical';
import {
  findPatientAccount,
  isPatientLoginTaken,
  registerPatientAccount,
} from '../data/patient-accounts';

interface DemoData {
  anchor_date: string;
  doctor: { login: string; password: string; full_name: string };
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
  return localIsoDateTime(
    new Date(parseDate(iso).getTime() + dayShift * 86_400_000),
  );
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

/**
 * Алфавит пароля как на бэкенде: без похожих символов (0/O, 1/l/I),
 * чтобы пароль можно было продиктовать по телефону.
 */
export const DEMO_PASSWORD_ALPHABET =
  'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * Пароль нового пациента (12 символов).
 * Раньше индекс считался как `Math.random() * 55` при алфавите из 54
 * символов: примерно в каждом пятом пароле символ оказывался `undefined`
 * и итоговая длина была меньше 12.
 */
export function generateDemoPassword(length = 12): string {
  let password = '';
  for (let i = 0; i < length; i += 1) {
    const index = Math.floor(Math.random() * DEMO_PASSWORD_ALPHABET.length);
    password += DEMO_PASSWORD_ALPHABET[index];
  }
  return password;
}

export function generateDemoLogin(): string {
  return generateMeaningfulLogin();
}

/**
 * Упражнения программы по явному плану: занятий в неделю и целевые
 * повторы берутся по каждому упражнению отдельно.
 */
function programExercises(
  planned: ProgramDetail['planned_sessions'],
  periodWeeks: number,
): ProgramExercise[] {
  const weeks = Math.max(1, periodWeeks);
  const byExercise = new Map<
    ProgramExercise['exercise_id'],
    { sessions: number; target: number }
  >();
  for (const session of planned) {
    for (const exercise of session.exercises) {
      const row = byExercise.get(exercise.exercise_id) ?? {
        sessions: 0,
        target: 0,
      };
      row.sessions += 1;
      row.target = Math.max(row.target, exercise.sets * exercise.reps_per_set);
      byExercise.set(exercise.exercise_id, row);
    }
  }
  return [...byExercise.entries()].map(([exercise_id, row]) => ({
    exercise_id,
    sessions_per_week: Math.max(1, Math.round(row.sessions / weeks)),
    target_reps: row.target,
  }));
}

/** Назначения в демо-режиме: id пациента → текущее назначение. */
const programs = new Map<string, ProgramDetail>();

/** Медкарты: id пациента → карта (правится в памяти сессии). */
const medicalCards = new Map<string, MedicalCard>();

/** Отзывы пациентов: id сессии → отзыв. */
const feedbacks = new Map<string, PatientFeedback>();

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const APP_SETTINGS_KEY = 'therapy.app-settings.v1';

function loadAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(APP_SETTINGS_KEY);
    if (!raw) return { only_current_date: true };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { only_current_date: parsed.only_current_date !== false };
  } catch {
    return { only_current_date: true };
  }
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
  async login(login, password, role = 'doctor'): Promise<AuthInfo> {
    await delay(350);
    if (role === 'patient') {
      const account = findPatientAccount(login, password);
      if (!account) throw new ApiError(401, 'Неверный логин или пароль');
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
      login.trim().toLowerCase() === data.doctor.login &&
      password === data.doctor.password;
    if (!ok) {
      throw new ApiError(401, 'Неверный логин или пароль');
    }
    return {
      access_token: 'demo-token',
      role: 'doctor',
      full_name: data.doctor.full_name,
    };
  },

  async suggestLogin() {
    await delay(100);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const login = generateDemoLogin();
      if (!isPatientLoginTaken(login) && login !== data.doctor.login) {
        return { login };
      }
    }
    throw new ApiError(409, 'Не удалось сгенерировать свободный логин');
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
    const login = input.login.trim().toLowerCase();
    // Проверяем и созданных в сессии, и демо-пациентов: иначе регистрация
    // «перевесит» существующую учётку на нового пациента, и демо-вход
    // перестанет работать.
    if (isPatientLoginTaken(login) || login === data.doctor.login) {
      throw new ApiError(409, 'Пациент с таким логином уже существует');
    }
    const id = `p-demo-${Date.now()}`;
    const created: Patient = {
      id,
      full_name: login,
      birth_year: 0,
      program: null,
    };
    patients.push(created);
    // Пациент должен сразу уметь войти с выданным паролем.
    registerPatientAccount(id, login, input.password);
    return {
      id,
      login,
      role: 'patient',
      initial_password: input.password,
    };
  },

  /**
   * Сохранение результата тренировки пациентом.
   * Замыкает цикл «пациент занимается → врач видит»: сессия попадает в
   * общий массив, поэтому меняются и «Выполнение», и карточка занятия,
   * и агрегаты в списке пациентов.
   */
  async saveSession(input): Promise<SessionDetail> {
    await delay(250);
    const patient = patients.find((p) => p.id === input.patient_id);
    if (!patient) throw new ApiError(404, 'Пациент не найден');

    const totalReps = Math.max(1, input.total_reps);
    const correctReps = Math.min(totalReps, Math.max(0, input.correct_reps));
    // Локальное время без зоны: `toISOString()` даёт UTC и в восточных
    // часовых поясах относит вечернюю тренировку к предыдущему дню.
    const createdAt = localIsoDateTime();

    const summary = {
      exercise_id: input.exercise_id,
      total_reps: totalReps,
      correct_reps: correctReps,
      correct_ratio: correctReps / totalReps,
      rom: {},
      technique_counts: {},
      tracking_lost_count: 0,
      tracked_ratio: 1,
      duration_ms: Math.max(1000, input.duration_ms),
      summary_state: 'completed' as const,
    };

    const detail: SessionDetail = {
      id: `s-live-${Date.now()}`,
      patient_id: input.patient_id,
      exercise_id: input.exercise_id,
      started_at: input.started_at ?? createdAt,
      device: 'web',
      summary,
      reps: [],
      technique_events: [],
      feedback: null,
    };

    sessions.push(detail);
    return { ...detail };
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
        exercises: programExercises(
          detail.planned_sessions,
          detail.assignment.period_weeks,
        ),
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

  async appSettings(): Promise<AppSettings> {
    await delay(120);
    return loadAppSettings();
  },

  async updateAppSettings(patch): Promise<AppSettings> {
    await delay(120);
    const next: AppSettings = {
      only_current_date: patch.only_current_date ?? loadAppSettings().only_current_date,
    };
    localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(next));
    return next;
  },
};

/** Демо-учётка врача для подсказки на экране входа. */
export const demoCredentials = {
  login: data.doctor.login,
  password: data.doctor.password,
};

/** День генерации демо-данных (для отладки). */
export const demoAnchorDate = isoDay(new Date(data.anchor_date));

/** Пустая медкарта для нового пациента (реэкспорт для удобства). */
export { emptyMedicalCard };