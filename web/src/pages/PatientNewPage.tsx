// Создание пациента: форма + показ сгенерированного пароля один раз.

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import type { PatientCreated } from '../api/types';
import { ErrorBox } from '../components/ui';

interface FormState {
  full_name: string;
  email: string;
  birth_year: string;
}

const EMPTY: FormState = { full_name: '', email: '', birth_year: '' };

/** Проверка формы: возвращает текст ошибки или null. */
function validate(form: FormState): string | null {
  if (!form.full_name.trim()) return 'Укажите ФИО пациента';
  if (form.full_name.trim().split(/\s+/).length < 2) {
    return 'Укажите фамилию и имя (можно с отчеством)';
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
    return 'Укажите корректный e-mail';
  }
  if (form.birth_year.trim()) {
    const year = Number(form.birth_year);
    const current = new Date().getFullYear();
    if (!Number.isInteger(year) || year < 1900 || year > current) {
      return `Год рождения — от 1900 до ${current}`;
    }
  }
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
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        birth_year: form.birth_year.trim() ? Number(form.birth_year) : null,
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
          <p className="page-sub">
            {created.full_name} · {created.email}
          </p>
        </div>

        <div className="card">
          <h2>Данные для входа</h2>
          <p className="card-note">
            Передайте пациенту e-mail и пароль. Пароль показывается один раз —
            сохраните его сейчас.
          </p>
          <div className="credentials">
            <div className="credentials-row">
              <span className="cell-secondary">E-mail</span>
              <code className="credentials-value">{created.email}</code>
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
          После создания можно сразу назначить программу. Пароль сгенерируется
          автоматически и будет показан один раз.
        </p>
      </div>

      {error && <ErrorBox message={error} />}

      <form className="card form-card" onSubmit={submit}>
        <label className="field">
          <span>ФИО *</span>
          <input
            type="text"
            value={form.full_name}
            onChange={(e) => set('full_name', e.target.value)}
            placeholder="Иванова Анна Сергеевна"
            autoFocus
            required
          />
        </label>

        <label className="field">
          <span>E-mail *</span>
          <input
            type="email"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            placeholder="anna@example.com"
            autoComplete="off"
            required
          />
        </label>

        <label className="field">
          <span>Год рождения</span>
          <input
            type="number"
            value={form.birth_year}
            onChange={(e) => set('birth_year', e.target.value)}
            placeholder="1992"
            min={1900}
            max={new Date().getFullYear()}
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