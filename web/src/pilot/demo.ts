// Демо-адаптер пилота: те же методы, что live API, без backend.
// Данные хранятся в localStorage, чтобы создание/назначение были заметны.

import { ApiError } from '../api/types';
import { generateMeaningfulLogin } from '../lib/logins';
import {
  defaultSettings,
  enabledSlots,
  normalizeSettings,
  PROGRAM_TITLE,
  repsForComplex,
  SLOTS,
} from './programSettings';
import type {
  ChatMessage,
  ChatThread,
  PilotApi,
  PilotCreateInput,
  PilotCreatedPatient,
  PilotLoginSuggestion,
  PilotPatient,
  PilotSession,
  ProgramStatus,
} from './types';

const STORAGE_KEY = 'lfk-pilot-demo-v2';

interface DemoState {
  anchor: string;
  patients: PilotPatient[];
  sessions: PilotSession[];
  messages: ChatMessage[];
}

function isoDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00`);
  date.setDate(date.getDate() + days);
  return isoDay(date);
}

function makeSessions(
  patientId: string,
  anchor: string,
  variant: number,
  settings = defaultSettings(),
): PilotSession[] {
  const sessions: PilotSession[] = [];
  const startOffset = variant === 1 ? -2 : -6;
  for (let day = 0; day < 7; day += 1) {
    const offset = startOffset + day;
    const date = addDays(anchor, offset);
    const isPast = offset < 0;
    const isToday = offset === 0;
    for (const { key: slot } of SLOTS) {
      if (!settings.complexes[slot].enabled) continue;
      const missed = (variant === 0 && offset === -2 && slot === 'evening')
        || (variant === 1 && offset === -1 && slot === 'day')
        || (variant === 2 && offset === -1 && slot === 'evening');
      const doneToday = isToday && (
        variant === 0
          ? slot === 'morning'
          : variant === 1
            ? slot !== 'evening'
            : true
      );
      const done = (isPast && !missed) || doneToday;
      const base = slot === 'morning' ? 750 : slot === 'day' ? 780 : 845;
      const repsPlan = repsForComplex(settings, slot);
      sessions.push({
        id: `${patientId}-${date}-${slot}`,
        date,
        slot,
        status: done ? 'COMPLETED' : 'PENDING',
        duration_seconds: done ? base + ((Math.abs(offset) * 17 + variant * 11) % 120) : null,
        systolic: done ? 118 + (Math.abs(offset) % 4) * 3 + variant : null,
        diastolic: done ? 74 + (Math.abs(offset) % 3) * 2 : null,
        pulse: done ? 72 + ((offset + 10 + variant) % 8) : null,
        reps_done: done ? repsPlan : null,
        reps_plan: repsPlan,
      });
    }
  }
  return sessions;
}
function chatMessage(
  patientId: string,
  senderRole: ChatMessage['sender_role'],
  body: string,
  minutesAgo: number,
): ChatMessage {
  return {
    id: `m-${patientId}-${minutesAgo}`,
    patient_id: patientId,
    sender_id: senderRole === 'doctor' ? 'doctor' : patientId,
    sender_role: senderRole,
    body,
    created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  };
}

function seed(): DemoState {
  const anchor = isoDay(new Date());
  const patients: PilotPatient[] = [
    {
      id: 'anna',
      full_name: 'Иванова Анна Сергеевна',
      login: 'kindanna',
      today_completed: 1,
      today_total: 3,
      program_completion: 0.72,
      program: {
        title: PROGRAM_TITLE,
        assigned_at: addDays(anchor, -6),
        settings: defaultSettings(),
      },
      program_status: 'В процессе',
      strike: 2,
      miss: 0,
    },
    {
      id: 'petrov',
      full_name: 'Петров Дмитрий Александрович',
      login: 'bravepetr',
      today_completed: 0,
      today_total: 3,
      program_completion: 0.18,
      program: {
        title: PROGRAM_TITLE,
        assigned_at: addDays(anchor, -2),
        settings: defaultSettings(),
      },
      program_status: 'В процессе',
      strike: 1,
      miss: 1,
    },
    {
      id: 'kozlov',
      full_name: 'Козлов Игорь Валерьевич',
      login: 'gentleigor',
      today_completed: 3,
      today_total: 3,
      program_completion: 0.94,
      program: {
        title: PROGRAM_TITLE,
        assigned_at: addDays(anchor, -6),
        settings: defaultSettings(),
      },
      program_status: 'В процессе',
      strike: 4,
      miss: 0,
    },
  ];
  return {
    anchor,
    patients,
    sessions: patients.flatMap((patient, index) => makeSessions(patient.id, anchor, index)),
    messages: [
      chatMessage('anna', 'patient', 'Здравствуйте! Мне сегодня было немного тяжело.', 180),
      chatMessage('anna', 'doctor', 'Здравствуйте, Анна. Спасибо, что написали. Как самочувствие сейчас?', 170),
      chatMessage('anna', 'patient', 'Улучшилось после отдыха.', 24),
      chatMessage('petrov', 'doctor', 'Напоминаю: сегодня нужно выполнить утренний комплекс.', 90),
      chatMessage('kozlov', 'patient', 'Все упражнения выполнены, давление нормальное.', 300),
    ],
  };
}

function load(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
        if (parsed.anchor === isoDay(new Date()) && Array.isArray(parsed.patients)) {
          return {
            ...parsed,
            patients: parsed.patients.map((patient) => ({
              ...patient,
              login:
                patient.login ??
                (patient as unknown as { email?: string }).email ??
                '',
              today_total: patient.today_total ?? (patient.program ? 3 : 0),
              program_completion: patient.program_completion ?? null,
              program_status: patient.program_status ?? null,
              strike: patient.strike ?? 0,
              miss: patient.miss ?? 0,
              program: patient.program
                ? {
                    ...patient.program,
                    title: patient.program.title || PROGRAM_TITLE,
                    settings: normalizeSettings(patient.program.settings),
                  }
                : null,
            })),
            messages: Array.isArray(parsed.messages) ? parsed.messages : [],
          };
        }
    }
  } catch {
    // повреждённое хранилище — пересоздаём
  }
  const fresh = seed();
  save(fresh);
  return fresh;
}

function save(state: DemoState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // приватный режим — работаем в памяти
  }
}

function withProgress(state: DemoState, patient: PilotPatient): PilotPatient {
  const today = isoDay(new Date());
  const patientSessions = state.sessions.filter((session) =>
    session.id.startsWith(`${patient.id}-`),
  );
  const todayCompleted = patientSessions.filter(
    (session) => session.date === today && session.status === 'COMPLETED',
  ).length;
  const settings = normalizeSettings(patient.program?.settings);
  const plannedComplexes = patient.program
    ? settings.duration_days * enabledSlots(settings).length
    : 0;
  const doneComplexes = patientSessions.filter(
    (session) => session.status === 'COMPLETED',
  ).length;
  const doneDays = new Set(
    patientSessions
      .filter((session) => session.status === 'COMPLETED' && session.date <= today)
      .map((session) => session.date),
  );

  let programStatus: ProgramStatus | null = null;
  let strike = 0;
  let miss = 0;
  if (patient.program) {
    const end = addDays(patient.program.assigned_at, settings.duration_days - 1);
    const last = end < today ? end : today;
    for (let day = patient.program.assigned_at; day < last; day = addDays(day, 1)) {
      if (doneDays.has(day)) {
        strike += 1;
        miss = 0;
      } else {
        strike = 0;
        miss += 1;
      }
    }
    if (doneDays.has(last)) {
      strike += 1;
      miss = 0;
    }
    programStatus =
      today > end ? 'Выполнена' : doneDays.size > 0 ? 'В процессе' : 'Назначена';
  }

  return {
    ...patient,
    today_completed: todayCompleted,
    today_total: patient.program ? enabledSlots(settings).length : 0,
    program_completion: plannedComplexes > 0
      ? Math.min(1, doneComplexes / plannedComplexes)
      : patient.program_completion,
    program_status: programStatus,
    strike,
    miss,
  };
}

function randomPassword(): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let value = '';
  for (let i = 0; i < 12; i += 1) {
    value += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return value;
}

export function createDemoPilotApi(): PilotApi {
  const state = load();

  function sortedMessages(patientId: string): ChatMessage[] {
    return state.messages
      .filter((message) => message.patient_id === patientId)
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  }

  function threads(): ChatThread[] {
    return state.patients
      .map((patient) => {
        const patientMessages = sortedMessages(patient.id);
        return {
          patient_id: patient.id,
          patient_name: patient.full_name,
          login: patient.login,
          last_message: patientMessages[patientMessages.length - 1] ?? null,
        } satisfies ChatThread;
      })
      .sort((a, b) => {
        const aTime = a.last_message ? Date.parse(a.last_message.created_at) : 0;
        const bTime = b.last_message ? Date.parse(b.last_message.created_at) : 0;
        return bTime - aTime;
      });
  }

  return {
    async patients() {
      return state.patients.map((patient) => withProgress(state, patient));
    },

    async patient(id) {
      const patient = state.patients.find((item) => item.id === id);
      if (!patient) throw new ApiError(404, 'Пациент не найден');
      return withProgress(state, patient);
    },

    async program(patientId) {
      const patient = state.patients.find((item) => item.id === patientId);
      if (!patient) throw new ApiError(404, 'Пациент не найден');
      if (!patient.program) return null;
      return {
        ...patient.program,
        settings: normalizeSettings(patient.program.settings),
      };
    },

    async suggestLogin(): Promise<PilotLoginSuggestion> {
      const taken = new Set(state.patients.map((p) => p.login.toLowerCase()));
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const login = generateMeaningfulLogin();
        if (!taken.has(login)) return { login };
      }
      throw new ApiError(409, 'Не удалось сгенерировать свободный логин');
    },

    async createPatient(input: PilotCreateInput): Promise<PilotCreatedPatient> {
      const login = input.login.trim().toLowerCase();
      if (state.patients.some((p) => p.login.toLowerCase() === login)) {
        throw new ApiError(409, 'Пользователь с таким логином уже существует');
      }
      const id = `p-${Date.now().toString(36)}`;
      const password = input.password?.trim() || randomPassword();
      const patient: PilotPatient = {
        id,
        full_name: login,
        login,
        today_completed: 0,
        today_total: 0,
        program_completion: null,
        program: null,
        program_status: null,
        strike: 0,
        miss: 0,
      };
      state.patients.push(patient);
      save(state);
      return { id, login: patient.login, initial_password: password };
    },

    async assignProgram(patientId, input) {
      const patient = state.patients.find((item) => item.id === patientId);
      if (!patient) throw new ApiError(404, 'Пациент не найден');
      const settings = normalizeSettings(input.settings);
      patient.program = {
        title: PROGRAM_TITLE,
        assigned_at: input.start_date,
        settings,
      };
      state.sessions = state.sessions.filter((s) => !s.id.startsWith(`${patientId}-`));
      for (let offset = 0; offset < settings.duration_days; offset += 1) {
        const date = addDays(input.start_date, offset);
        for (const slot of enabledSlots(settings)) {
          state.sessions.push({
            id: `${patientId}-${date}-${slot}`,
            date,
            slot,
            status: 'PENDING',
            duration_seconds: null,
            systolic: null,
            diastolic: null,
            pulse: null,
            reps_done: null,
            reps_plan: repsForComplex(settings, slot),
          });
        }
      }
      for (const session of state.sessions) {
        if (
          session.id.startsWith(`${patientId}-`) &&
          session.date < state.anchor
        ) {
          session.status = 'COMPLETED';
          session.duration_seconds = 720;
          session.systolic = 120;
          session.diastolic = 80;
          session.pulse = 75;
          session.reps_done = session.reps_plan;
        }
      }
      save(state);
    },

    async resetPassword(patientId): Promise<PilotCreatedPatient> {
      const patient = state.patients.find((item) => item.id === patientId);
      if (!patient) throw new ApiError(404, 'Пациент не найден');
      return {
        id: patient.id,
        login: patient.login,
        initial_password: randomPassword(),
      };
    },

    async chats() {
      return threads();
    },

    async messages(patientId) {
      if (!state.patients.some((patient) => patient.id === patientId)) {
        throw new ApiError(404, 'Пациент не найден');
      }
      return sortedMessages(patientId);
    },

    async sendMessage(patientId, body) {
      const patient = state.patients.find((item) => item.id === patientId);
      if (!patient) throw new ApiError(404, 'Пациент не найден');
      const text = body.trim();
      if (!text) throw new ApiError(422, 'Сообщение не может быть пустым');
      const message: ChatMessage = {
        id: `m-${Date.now().toString(36)}`,
        patient_id: patientId,
        sender_id: 'doctor',
        sender_role: 'doctor',
        body: text,
        created_at: new Date().toISOString(),
      };
      state.messages.push(message);
      save(state);
      return message;
    },

    async sessions(patientId, from, to) {
      return state.sessions.filter(
        (session) =>
          session.id.startsWith(`${patientId}-`) &&
          session.date >= from &&
          session.date <= to,
      );
    },
  };
}
