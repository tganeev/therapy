// Окно входа: только поля «логин» и «пароль».

import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Role } from '../api/types';
import { useAuth } from '../auth/AuthContext';

export function LoginPage({ role = 'doctor' }: { role?: Role }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [loginValue, setLoginValue] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const loggedRole = await login(loginValue, password, role);
      navigate(loggedRole === 'patient' ? '/patient' : '/patients');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось войти');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <svg className="login-mark" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="2" y="2" width="60" height="60" rx="14" fill="#0f766e" />
          <path d="M29 14h6v11h11v6H35v19h-6V31H18v-6h11z" fill="#fff" />
        </svg>
        <h1>Виртуальный инструктор ЛФК</h1>

        {error && <div className="error-box">{error}</div>}

        <label className="field">
          <span>Логин</span>
          <input
            type="text"
            name="login"
            autoComplete="username"
            value={loginValue}
            onChange={(e) => setLoginValue(e.target.value)}
            placeholder="Логин"
            required
            autoFocus
          />
        </label>
        <label className="field">
          <span>Пароль</span>
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
          />
        </label>

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
      <p className="login-disclaimer">
        Исследовательский прототип. Не является медицинским изделием, не ставит
        диагнозов и не заменяет очную консультацию специалиста.
      </p>
    </div>
  );
}
