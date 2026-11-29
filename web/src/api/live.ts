// Live-клиент к FastAPI-бэкенду (контракт — docs/web-api-contract.md).
// Включается переменной окружения VITE_API_BASE при сборке/запуске;
// без неё приложение работает в демо-режиме.
//
// Разделы, которых в контракте бэкенда пока нет (медкарта, отзывы),
// честно отвечают 501 — интерфейс подскажет, что раздел доступен только
// в демо-режиме. Пациентский контур чтения уже поддержан.

import type {
  AppSettings,
  AuthInfo,
  CabinetApi,
  LoginSuggestion,
  MedicalCard,
  PatientCabinetOverview,
  PatientCreated,
  PatientDetail,
  PatientFeedback,
  PatientOverview,
  ProgramAssignInput,
  ProgramDetail,
  SaveSessionInput,
  SessionDetail,
  WorkoutView,
} from './types';
import { ApiError } from './types';
import { buildWorkouts, planFromProgram } from '../lib/workouts';

const RAW_API_BASE = import.meta.env.VITE_API_BASE as string | undefined;

export const API_BASE: string | undefined =
  RAW_API_BASE === 'same-origin' ? '/same-origin' : RAW_API_BASE;

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler = () => {};
export function setUnauthorizedHandler(handler: UnauthorizedHandler) {
  onUnauthorized = handler;
}

async function request<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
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
  if (response.status === 401 && token) {
    onUnauthorized();
    throw new ApiError(401, 'Сессия истекла. Войдите снова.');
  }
  if (!response.ok) {
    let message = `Ошибка сервера (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) message = body.detail;
    } catch {
      // тело не JSON — оставляем стандартное сообщение
    }
    throw new ApiError(response.status, message);
  }
  return (await response.json()) as T;
}

/**
 * Раздел не реализован на бэкенде — только демо-режим.
 *
 * Возвращает отклонённый промис, а не бросает синхронно: методы контракта
 * типизированы как Promise, и синхронный throw из не-async стрелки в useAsync
 * пробивает useEffect и роняет страницу в ErrorBoundary.
 */
function notInDemo(): Promise<never> {
  return Promise.reject(
    new ApiError(501, 'Раздел доступен только в демо-режиме'),
  );
}

export function liveApi(token: string): CabinetApi {
  return {
    async login(
      login: string,
      password: string,
      _role = 'doctor',
    ): Promise<AuthInfo> {
      return request<AuthInfo>('/api/v1/auth/login', '', {
        method: 'POST',
        body: JSON.stringify({ login, password }),
      });
    },
    suggestLogin: () =>
      request<LoginSuggestion>('/api/v1/doctor/patients/suggest-login', token),
    patients: () => request<PatientOverview[]>('/api/v1/doctor/patients', token),
    patient: (id) =>
      request<PatientDetail>(`/api/v1/doctor/patients/${id}`, token),
    session: (id) =>
      request<SessionDetail>(`/api/v1/doctor/sessions/${id}`, token),
    createPatient: (input) =>
      request<PatientCreated>('/api/v1/doctor/patients', token, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    program: (patientId) =>
      request<ProgramDetail>(
        `/api/v1/doctor/patients/${patientId}/program`,
        token,
      ),
    assignProgram: (patientId, input: ProgramAssignInput) =>
      request<ProgramDetail>(
        `/api/v1/doctor/patients/${patientId}/program`,
        token,
        {
          method: 'PUT',
          body: JSON.stringify(input),
        },
      ),
    workouts: async (_patientId: string): Promise<WorkoutView[]> => {
      const overview = await request<PatientCabinetOverview>(
        '/api/v1/patient/overview',
        token,
      );
      const planned = overview.program?.planned_sessions?.length
        ? overview.program.planned_sessions
        : planFromProgram(overview.patient);
      return buildWorkouts(planned, overview.sessions);
    },
    medicalCard: (_patientId: string): Promise<MedicalCard> => notInDemo(),
    updateMedicalCard: (
      _patientId: string,
      _patch: Partial<MedicalCard>,
    ): Promise<MedicalCard> => notInDemo(),
    sessionFeedback: (_sessionId: string): Promise<PatientFeedback | null> =>
      notInDemo(),
    saveFeedback: (
      _sessionId: string,
      _feedback: PatientFeedback,
    ): Promise<PatientFeedback> => notInDemo(),
    saveSession: (_input: SaveSessionInput): Promise<SessionDetail> =>
      notInDemo(),
    appSettings: (): Promise<AppSettings> =>
      request<AppSettings>('/api/v1/doctor/settings/only-current-date', token),
    updateAppSettings: (patch: Partial<AppSettings>): Promise<AppSettings> =>
      request<AppSettings>('/api/v1/doctor/settings/only-current-date', token, {
        method: 'PUT',
        body: JSON.stringify({ only_current_date: patch.only_current_date }),
      }),
  };
}