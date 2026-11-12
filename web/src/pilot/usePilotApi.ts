import { useMemo } from 'react';
import { isDemoMode } from '../api';
import { useAuth } from '../auth/AuthContext';
import { createDemoPilotApi } from './demo';
import { createLivePilotApi } from './live';
import type { PilotApi } from './types';

/** Live при VITE_API_BASE и токене, иначе демо-адаптер. */
export function usePilotApi(): PilotApi {
  const { token } = useAuth();
  return useMemo(
    () => (!isDemoMode && token ? createLivePilotApi(token) : createDemoPilotApi()),
    [token],
  );
}
