// Формы 2–3. Вход врачом или пациентом (один экран, ролевой параметр).

import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { demoCredentials, demoPatientCredentials } from '../api';
import type { Role } from '../api/types';
import { useAuth } from '../auth/AuthContext';

export function LoginPage({ role = 'doctor' }: { role?: Role }) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isDoctor = role === 'doctor';
  const demo = isDoctor ? demoCredentials : demoPatientCredentials;

  async function submit(
    e: FormEvent,
    creds?: { email: string; password: string },
  ) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const loggedRole = await login(
        creds?.email ?? email,
        creds?.password ?? password,
        role,
      );
      navigate(loggedRole === 'patient' ? '/patient' : '/patients');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось войти');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={(e) => submit(e)}>
        <svg className="login-mark" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="2" y="2" width="60" height="60" rx="14" fill="#0f766e" />
          <path d="M29 14h6v11h11v6H35v19h-6V31H18v-6h11z" fill="#fff" />
        </svg>
        <h1>Виртуальный инструктор ЛФК</h1>
        <p className="login-subtitle">
          {isDoctor ? 'Кабинет врача · вход' : 'Тренировки · вход'}
        </p>

        {error && <div className="error-box">{error}</div>}

        <label className="field">
          <span>E-mail</span>
          <input
            type="email"
            name="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={isDoctor ? 'doctor@example.com' : 'patient@example.com'}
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

        <button
          type="button"
          className="btn btn-ghost btn-block"
          disabled={busy}
          onClick={(e) => submit(e, demo)}
        >
          {isDoctor
            ? `Войти как демо-врач (${demo.email})`
            : `Войти как демо-пациент (${demo.email})`}
        </button>

        <Link className="btn btn-ghost btn-block" to="/legacy">
          ← Назад к выбору роли
        </Link>

        <p className="login-note">
          {isDoctor
            ? 'Демо-режим работает без сервера: данные сгенерированы из golden-фикстур эталонного движка. Боевой режим включается переменной VITE_API_BASE.'
            : 'Демо-режим: тренировки и результаты берутся из демонстрационных данных. Боевой режим включается переменной VITE_API_BASE.'}
        </p>
      </form>
      <p className="login-disclaimer">
        Исследовательский прототип. Не является медицинским изделием, не ставит
        диагнозов и не заменяет очную консультацию специалиста.
      </p>
    </div>
  );
}