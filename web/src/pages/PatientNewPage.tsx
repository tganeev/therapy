// Создание пациента: логин + пароль, показ учётных данных один раз.

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import type { PatientCreated } from '../api/types';
import { ErrorBox } from '../components/ui';

interface FormState {
  login: string;
  password: string;
}

const EMPTY: FormState = { login: '', password: '' };

/** Проверка формы: возвращает текст ошибки или null. */
function validate(form: FormState): string | null {
  if (!/^[a-z]{8}$/.test(form.login.trim())) {
    return 'Логин — 8 строчных латинских букв (например, kindlyfr)';
  }
  if (!form.password) return 'Укажите пароль пациента';
  return null;
}

export function PatientNewPage() {
  const api = useApi();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<PatientCreated | null>(null);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  }

  async function generateLogin() {
    setError(null);
    try {
      const suggestion = await api.suggestLogin();
      set('login', suggestion.login);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сгенерировать логин');
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validate(form);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.createPatient({
        login: form.login.trim().toLowerCase(),
        password: form.password,
      });
      setCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать пациента');
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <section>
        <Link className="back-link" to="/patients">
          ← Пациенты
        </Link>
        <div className="page-head">
          <h1>Пациент создан</h1>
          <p className="page-sub">{created.login}</p>
        </div>

        <div className="card">
          <h2>Данные для входа</h2>
          <p className="card-note">
            Передайте пациенту логин и пароль. Пароль показывается один раз —
            сохраните его сейчас.
          </p>
          <div className="credentials">
            <div className="credentials-row">
              <span className="cell-secondary">Логин</span>
              <code className="credentials-value">{created.login}</code>
            </div>
            <div className="credentials-row">
              <span className="cell-secondary">Пароль</span>
              <code className="credentials-value">{created.initial_password}</code>
            </div>
          </div>
        </div>

        <div className="actions-row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate(`/patients/${created.id}/program`)}
          >
            Назначить программу →
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/patients')}>
            К списку пациентов
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setCreated(null);
              setForm(EMPTY);
            }}
          >
            Создать ещё
          </button>
        </div>
      </section>
    );
  }

  return (
    <section>
      <Link className="back-link" to="/patients">
        ← Пациенты
      </Link>
      <div className="page-head">
        <h1>Новый пациент</h1>
        <p className="page-sub">
          Логин — 8 строчных латинских букв. Пароль введите сами и передайте
          пациенту: после создания он будет показан один раз.
        </p>
      </div>

      {error && <ErrorBox message={error} />}

      <form className="card form-card" onSubmit={submit}>
        <label className="field">
          <span>Логин *</span>
          <div className="actions-row">
            <input
              type="text"
              value={form.login}
              onChange={(e) => set('login', e.target.value)}
              pattern="[a-z]{8}"
              placeholder="kindlyfr"
              autoComplete="off"
              required
            />
            <button type="button" className="btn btn-ghost" onClick={generateLogin}>
              Сгенерировать
            </button>
          </div>
        </label>

        <label className="field">
          <span>Пароль *</span>
          <input
            type="text"
            value={form.password}
            onChange={(e) => set('password', e.target.value)}
            placeholder="Введите пароль пациента"
            autoComplete="new-password"
            required
          />
        </label>

        <div className="actions-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Создаём…' : 'Создать пациента'}
          </button>
          <Link className="btn btn-ghost" to="/patients">
            Отмена
          </Link>
        </div>
      </form>
    </section>
  );
}
