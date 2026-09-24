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

const STORAGE_KEY = 'lfk-doctor-auth';

interface StoredAuth {
  access_token: string;
  full_name: string;
}

interface AuthContextValue {
  isDemoMode: boolean;
  token: string | null;
  fullName: string | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStored(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuth;
    if (parsed.access_token && parsed.full_name) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<StoredAuth | null>(loadStored);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setAuth(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const info = await loginApi.login(email, password);
    const stored: StoredAuth = {
      access_token: info.access_token,
      full_name: info.full_name,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    setAuth(stored);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => logout());
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      isDemoMode,
      token: auth?.access_token ?? null,
      fullName: auth?.full_name ?? null,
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
