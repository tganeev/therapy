import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorBox } from '../components/ui';
import type { PilotCreatedPatient } from './types';
import { usePilotApi } from './usePilotApi';

interface FormState {
  full_name: string;
  email: string;
  password: string;
}

const EMPTY: FormState = { full_name: '', email: '', password: '' };

function generatePassword(): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

export function PilotPatientNewPage() {
  const api = usePilotApi();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<PilotCreatedPatient | null>(null);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.full_name.trim()) {
      setError('Укажите ФИО пациента');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
      setError('Укажите корректный e-mail');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await api.createPatient({
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password.trim() || undefined,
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
        <Link className="back-link" to="/patients">← Пациенты</Link>
        <div className="page-head">
          <h1>Пациент создан</h1>
          <p className="page-sub">{created.full_name} · {created.email}</p>
        </div>
        <div className="card">
          <h2>Данные для входа</h2>
          <p className="card-note">Пароль показывается один раз — сохраните его сейчас.</p>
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
          <button type="button" className="btn btn-primary" onClick={() => navigate(`/patients/${created.id}/program`)}>
            Назначить программу →
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/patients')}>
            К списку пациентов
          </button>
        </div>
      </section>
    );
  }

  return (
    <section>
      <Link className="back-link" to="/patients">← Пациенты</Link>
      <div className="page-head">
        <h1>Новый пациент</h1>
        <p className="page-sub">ФИО, e-mail и пароль для входа в приложение.</p>
      </div>

      {error && <ErrorBox message={error} />}

      <form className="card form-card" onSubmit={submit}>
        <label className="field">
          <span>ФИО *</span>
          <input value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="Иванова Анна Сергеевна" autoFocus required />
        </label>
        <label className="field">
          <span>E-mail *</span>
          <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="patient@example.ru" required />
        </label>
        <label className="field">
          <span>Пароль</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="text" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="Оставьте пустым — сгенерируем" />
            <button type="button" className="btn btn-ghost" onClick={() => set('password', generatePassword())}>
              Сгенерировать
            </button>
          </div>
        </label>
        <div className="actions-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Создаём…' : 'Создать пациента'}
          </button>
          <Link className="btn btn-ghost" to="/patients">Отмена</Link>
        </div>
      </form>
    </section>
  );
}
