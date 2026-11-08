// Выбор контура данных: live-бэкенд (VITE_API_BASE) или демо-режим.

import type { CabinetApi } from './types';
import { API_BASE, liveApi } from './live';
import { demoApi } from './demo';

export * from './types';
export { demoCredentials } from './demo';
export { demoPatientCredentials } from '../data/patient-accounts';
export { setUnauthorizedHandler } from './live';

export const isDemoMode = API_BASE === undefined;

/** Api-клиент с токеном; для входа используйте loginApi. */
export function apiFor(token: string | null): CabinetApi {
  if (!isDemoMode && token) return liveApi(token);
  return demoApi;
}

/** Клиент для экрана входа. */
export const loginApi: CabinetApi = isDemoMode ? demoApi : liveApi('');
