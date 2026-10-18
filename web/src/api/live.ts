// Live-клиент к FastAPI-бэкенду (контракт — docs/web-api-contract.md).
// Включается переменной окружения VITE_API_BASE при сборке/запуске;
// без неё приложение работает в демо-режиме.

import type {
  AuthInfo,
  CabinetApi,
  PatientCreated,
  PatientDetail,
  PatientOverview,
  ProgramAssignInput,
  ProgramDetail,
  SessionDetail,
} from './types';
import { ApiError } from './types';

export const API_BASE: string | undefined = import.meta.env
  .VITE_API_BASE as string | undefined;

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler = () => {};
export function setUnauthorizedHandler(handler: UnauthorizedHandler) {
  onUnauthorized = handler;
}

async function request<T>(path: string, token: string, init?: RequestInit): Promise<T> {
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

export function liveApi(token: string): CabinetApi {
  return {
    async login(email: string, password: string): Promise<AuthInfo> {
      const info = await request<AuthInfo>('/api/v1/auth/login', '', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      return info;
    },
    patients: () => request<PatientOverview[]>('/api/v1/doctor/patients', token),
    patient: (id) => request<PatientDetail>(`/api/v1/doctor/patients/${id}`, token),
    session: (id) => request<SessionDetail>(`/api/v1/doctor/sessions/${id}`, token),
    createPatient: (input) =>
      request<PatientCreated>('/api/v1/doctor/patients', token, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    program: (patientId) =>
      request<ProgramDetail>(`/api/v1/doctor/patients/${patientId}/program`, token),
    assignProgram: (patientId, input: ProgramAssignInput) =>
      request<ProgramDetail>(`/api/v1/doctor/patients/${patientId}/program`, token, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
  };
}
