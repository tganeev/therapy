// Состояние авторизации врача: токен в localStorage, доступ к api-клиенту.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiFor, isDemoMode, loginApi, setUnauthorizedHandler } from '../api';
import type { Role } from '../api/types';

const STORAGE_KEY = 'lfk-auth';
const LEGACY_STORAGE_KEY = 'lfk-doctor-auth';

interface StoredAuth {
  access_token: string;
  full_name: string;
  role: Role;
  patient_id?: string | null;
}

interface AuthContextValue {
  isDemoMode: boolean;
  token: string | null;
  fullName: string | null;
  /** Роль текущего пользователя; null — не авторизован. */
  role: Role | null;
  /** id пациента (только для роли `patient`). */
  patientId: string | null;
  login: (login: string, password: string, role?: Role) => Promise<Role>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStored(): StoredAuth | null {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuth;
    if (parsed.role === 'patient') {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      return null;
    }
    if (parsed.access_token && parsed.full_name) {
      // Записи от прежней версии (без role) считаем сессией врача: кабинет
      // исторически был только врачебным. Выход/повторный вход обновит поле.
      return { ...parsed, role: parsed.role ?? 'doctor' };
    }
    return null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<StoredAuth | null>(loadStored);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    setAuth(null);
  }, []);

  const login = useCallback(
    async (login: string, password: string, role: Role = 'doctor') => {
      const info = await loginApi.login(login, password, role);
      if (info.role !== 'doctor') {
        throw new Error('Вход пациента на сайте запрещён');
      }
      const stored: StoredAuth = {
        access_token: info.access_token,
        full_name: info.full_name,
        role: info.role,
        patient_id: info.patient_id,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
      setAuth(stored);
      return info.role;
    },
    [],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => logout());
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isDemoMode,
      token: auth?.access_token ?? null,
      fullName: auth?.full_name ?? null,
      role: auth?.role ?? null,
      patientId: auth?.patient_id ?? null,
      login,
      logout,
    }),
    [auth, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth вне AuthProvider');
  return ctx;
}

/** Текущий api-клиент (пересоздаётся при входе/выходе). */
export function useApi() {
  const { token } = useAuth();
  return useMemo(() => apiFor(token), [token]);
}
