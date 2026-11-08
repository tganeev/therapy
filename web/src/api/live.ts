// Live-клиент к FastAPI-бэкенду (контракт — docs/web-api-contract.md).
// Включается переменной окружения VITE_API_BASE при сборке/запуске;
// без неё приложение работает в демо-режиме.
//
// Разделы, которых в контракте бэкенда пока нет (медкарта, отзывы, занятия,
// пациентский вход), честно отвечают 501 — интерфейс подскажет, что раздел
// доступен только в демо-режиме.

import type {
  AuthInfo,
  CabinetApi,
  MedicalCard,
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

// Контур API задаётся VITE_API_BASE при сборке:
//   "same-origin" — API за тем же nginx, что отдаёт SPA (относительные URL);
//   абсолютный origin без слэша (http://host:8000) — прямые запросы браузера;
//   пусто/не задано — демо-режим без сервера (API_BASE === undefined).
const RAW_API_BASE = (import.meta.env.VITE_API_BASE ?? '').trim();

export const API_BASE: string | undefined =
  RAW_API_BASE === ''
    ? undefined
    : RAW_API_BASE === 'same-origin'
      ? ''
      : RAW_API_BASE.replace(/\/+$/, '');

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
  if (response.status === 401) {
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
    async login(email: string, password: string, role = 'doctor'): Promise<AuthInfo> {
      if (role === 'patient') {
        return notInDemo();
      }
      return request<AuthInfo>('/api/v1/auth/login', '', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    },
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
    workouts: (_patientId: string): Promise<WorkoutView[]> => notInDemo(),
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
  };
}