import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBox, Loading } from '../components/ui';
import { useAsync } from '../lib/useAsync';
import { usePilotApi } from './usePilotApi';

function isoToday(): string {
  const date = new Date();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function PilotProgramPage() {
  const { id = '' } = useParams();
  const api = usePilotApi();
  const navigate = useNavigate();
  const [startDate, setStartDate] = useState(isoToday);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patient = useAsync(() => api.patient(id), [api, id]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.assignProgram(id, { start_date: startDate });
      navigate(`/patients/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось назначить программу');
    } finally {
      setBusy(false);
    }
  }

  if (patient.loading) return <Loading />;
  if (patient.error) return <ErrorBox message={patient.error} />;

  return (
    <section>
      <Link className="back-link" to={`/patients/${id}`}>← К пациенту</Link>
      <div className="page-head">
        <h1>Назначение программы</h1>
        <p className="page-sub">
          {patient.data?.full_name} · комплекс мелкой моторики на 7 дней
        </p>
      </div>

      {error && <ErrorBox message={error} />}

      <form className="card form-card" onSubmit={submit}>
        <h2>Мелкая моторика</h2>
        <p className="card-note">
          На каждый день — утренний и вечерний комплексы по 6 упражнений.
          Программа развернётся на 7 дней с выбранной даты.
        </p>
        <label className="field">
          <span>Дата начала</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
        </label>
        <div className="actions-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Назначаем…' : 'Назначить'}
          </button>
          <Link className="btn btn-ghost" to={`/patients/${id}`}>Отмена</Link>
        </div>
      </form>
    </section>
  );
}
