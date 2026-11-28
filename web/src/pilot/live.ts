// Live-клиент пилота. Пути — от /api/v1, токен уже есть в AuthContext.
// Контракт: docs/pilot-api.md (его же реализует backend).

import { API_BASE } from '../api/live';
import { ApiError } from '../api/types';
import { enabledSlots, normalizeSettings, PROGRAM_TITLE } from './programSettings';
import type {
  ChatMessage,
  ChatThread,
  PilotProgram,
  PilotApi,
  PilotCreateInput,
  PilotCreatedPatient,
  PilotLoginSuggestion,
  PilotPatient,
  PilotSession,
  ProgramStatus,
  SessionStatus,
  Slot,
} from './types';

type Json = Record<string, unknown>;

async function request<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${(API_BASE ?? '').replace(/\/$/, '')}/api/v1${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(0, 'Сервер недоступен. Проверьте соединение.');
  }
  if (!response.ok) {
    let message = `Ошибка сервера (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) message = body.detail;
    } catch {
      // тело не JSON
    }
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeSlot(value: unknown): Slot {
  const raw = asString(value).toLowerCase();
  if (raw === 'morning' || raw === 'утро' || raw === 'утренний') return 'morning';
  if (raw === 'day' || raw === 'день' || raw === 'дневной') return 'day';
  return 'evening';
}

function normalizeStatus(value: unknown): SessionStatus {
  return asString(value).toUpperCase() === 'COMPLETED' ? 'COMPLETED' : 'PENDING';
}

function normalizeProgramStatus(value: unknown): ProgramStatus | null {
  const raw = asString(value);
  if (raw === 'Назначена' || raw === 'Установлена' || raw === 'В процессе' || raw === 'Выполнена') {
    return raw;
  }
  return null;
}

function normalizePatient(raw: Json): PilotPatient {
  const source = raw.patient && typeof raw.patient === 'object'
    ? (raw.patient as Json)
    : raw;
  const programRaw = source.program ?? raw.program;
  const program: PilotProgram | null = programRaw && typeof programRaw === 'object'
    ? {
        title: asString((programRaw as Json).title, PROGRAM_TITLE),
        assigned_at: asString((programRaw as Json).assigned_at ?? (programRaw as Json).starts_on, ''),
        settings: normalizeSettings((programRaw as Json).settings),
      }
    : null;
  return {
    id: asString(source.id),
    full_name: asString(source.full_name),
    login: asString(source.login ?? source.email),
    today_completed: asNumber(
      raw.today_completed
        ?? (source as Json).today_completed
        ?? raw.today_progress
        ?? raw.completed_today,
    ) ?? 0,
    today_total:
      asNumber(raw.today_total ?? (source as Json).today_total)
      ?? (program ? enabledSlots(program.settings ?? normalizeSettings(null)).length : 0),
    program_completion: asNumber(
      raw.program_completion ?? (source as Json).program_completion,
    ),
    program,
    program_status: normalizeProgramStatus(raw.program_status ?? (source as Json).program_status),
    strike: asNumber(raw.strike ?? (source as Json).strike) ?? 0,
    miss: asNumber(raw.miss ?? (source as Json).miss) ?? 0,
  };
}

function normalizeSession(raw: Json): PilotSession {
  const pressure = asString(raw.blood_pressure ?? raw.pressure);
  const [pressureSystolic, pressureDiastolic] = pressure.split('/');
  return {
    id: asString(raw.id),
    date: asString(raw.date ?? raw.session_date).slice(0, 10),
    slot: normalizeSlot(raw.slot ?? raw.complex ?? raw.time_of_day),
    status: normalizeStatus(raw.status),
    duration_seconds: asNumber(raw.duration_seconds ?? raw.duration),
    systolic: asNumber(raw.systolic ?? pressureSystolic),
    diastolic: asNumber(raw.diastolic ?? pressureDiastolic),
    pulse: asNumber(raw.pulse ?? raw.heart_rate),
    reps_done: asNumber(raw.reps_done ?? raw.repetitions_done),
    reps_plan: asNumber(raw.reps_plan ?? raw.repetitions_plan ?? raw.repetitions),
  };
}

function normalizeChatMessage(raw: Json): ChatMessage {
  return {
    id: asString(raw.id),
    patient_id: asString(raw.patient_id),
    sender_id: asString(raw.sender_id),
    sender_role: raw.sender_role === 'doctor' ? 'doctor' : 'patient',
    body: asString(raw.body),
    created_at: asString(raw.created_at),
  };
}

function normalizeChatThread(raw: Json): ChatThread {
  const last = raw.last_message as Json | null | undefined;
  return {
    patient_id: asString(raw.patient_id),
    patient_name: asString(raw.patient_name ?? raw.full_name),
    login: asString(raw.login),
    last_message: last ? normalizeChatMessage(last) : null,
  };
}

async function listPatients(token: string): Promise<PilotPatient[]> {
  const data = await request<unknown>('/doctor/patients', token);
  const rows = Array.isArray(data) ? data : (data as Json)?.items;
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => normalizePatient(row as Json));
}

export function createLivePilotApi(token: string): PilotApi {
  return {
    async suggestLogin(): Promise<PilotLoginSuggestion> {
      const data = await request<Json>('/doctor/patients/suggest-login', token);
      return { login: asString(data.login) };
    },

    patients: () => listPatients(token),

    async patient(id) {
      // TZ не требует GET /doctor/patients/{id}: берём пациента из списка.
      const rows = await listPatients(token);
      const found = rows.find((row) => row.id === id);
      if (!found) throw new ApiError(404, 'Пациент не найден');
      return found;
    },

    async program(patientId) {
      try {
        const data = await request<Json>(`/doctor/patients/${patientId}/program`, token);
        const assignment = (data.assignment ?? {}) as Json;
        return {
          title: asString(assignment.title, PROGRAM_TITLE),
          assigned_at: asString(assignment.starts_on, ''),
          settings: normalizeSettings(assignment.settings),
        };
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },

    async createPatient(input: PilotCreateInput): Promise<PilotCreatedPatient> {
      const data = await request<Json>('/doctor/patients', token, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return {
        id: asString(data.id),
        login: asString(data.login ?? data.email),
        initial_password: asString(data.initial_password ?? data.password),
      };
    },

    async assignProgram(patientId, input) {
      await request(`/doctor/patients/${patientId}/assign-program`, token, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    },

    async resetPassword(patientId): Promise<PilotCreatedPatient> {
      const data = await request<Json>(
        `/doctor/patients/${patientId}/reset-password`,
        token,
        { method: 'POST' },
      );
      return {
        id: asString(data.id),
        login: asString(data.login),
        initial_password: asString(data.initial_password),
      };
    },

    async chats() {
      const data = await request<unknown>('/doctor/chats', token);
      const rows = Array.isArray(data) ? data : (data as Json)?.items;
      if (!Array.isArray(rows)) return [];
      return rows.map((row) => normalizeChatThread(row as Json));
    },

    async messages(patientId) {
      const data = await request<unknown>(`/doctor/patients/${patientId}/messages`, token);
      const rows = Array.isArray(data) ? data : (data as Json)?.items;
      if (!Array.isArray(rows)) return [];
      return rows.map((row) => normalizeChatMessage(row as Json));
    },

    async sendMessage(patientId, body) {
      const data = await request<Json>(
        `/doctor/patients/${patientId}/messages`,
        token,
        { method: 'POST', body: JSON.stringify({ body }) },
      );
      return normalizeChatMessage(data);
    },

    async sessions(patientId, from, to) {
      const params = new URLSearchParams({ from, to });
      const data = await request<unknown>(
        `/doctor/patients/${patientId}/sessions?${params.toString()}`,
        token,
      );
      const rows = Array.isArray(data) ? data : (data as Json)?.items;
      if (!Array.isArray(rows)) return [];
      return rows.map((row) => normalizeSession(row as Json));
    },
  };
}
