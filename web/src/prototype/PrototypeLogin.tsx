import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';

export function PrototypeLogin({ onDemo }: { onDemo: () => void }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('demo@lfk.local');
  const [password, setPassword] = useState('demo123');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password, 'doctor');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось войти');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg)', padding: 20 }}>
      <form className="proto-card" style={{ width: 'min(420px, 100%)' }} onSubmit={submit}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 2 }}>Прототип · live API</div>
        <p className="proto-meta" style={{ marginBottom: 10 }}>Войдите врачом, чтобы загрузить реальные данные. Для демо-режима `VITE_API_BASE` не нужен.</p>
        {error && <div className="proto-quote" style={{ borderLeftColor: '#b3261e', color: '#b3261e', marginBottom: 9 }}>{error}</div>}
        <label className="proto-field"><span>E-mail</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
        <label className="proto-field"><span>Пароль</span><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
        <button type="submit" className="proto-btn primary" style={{ width: '100%', marginTop: 4 }} disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
        <p className="proto-note">Демо-врач: `demo@lfk.local` / `demo123`. Данные — с сервера `VITE_API_BASE`.</p>
        <button type="button" className="proto-btn ghost" style={{ width: '100%', marginTop: 6 }} onClick={onDemo}>Продолжить в демо (stroke)</button>
      </form>
    </div>
  );
}
