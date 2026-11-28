import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorBox, Loading } from '../components/ui';
import { loadDefaultSettings } from './defaultProgramSettings';
import { ProgramEditor } from './ProgramEditor';
import { normalizeSettings } from './programSettings';
import { useAsync } from '../lib/useAsync';
import { usePilotApi } from './usePilotApi';
import type { RehabProgramSettings } from './types';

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
  const [settings, setSettings] = useState<RehabProgramSettings>(loadDefaultSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patient = useAsync(() => api.patient(id), [api, id]);
  const program = useAsync(() => api.program(id), [api, id]);

  useEffect(() => {
    if (!program.data) return;
    setSettings(normalizeSettings(program.data.settings));
    if (program.data.assigned_at) setStartDate(program.data.assigned_at);
  }, [program.data]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api.assignProgram(id, { start_date: startDate, settings });
      navigate(`/patients/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось назначить программу');
    } finally {
      setBusy(false);
    }
  }

  if (patient.loading || program.loading) return <Loading />;
  if (patient.error) return <ErrorBox message={patient.error} />;
  if (program.error) return <ErrorBox message={program.error} />;

  const assigned = Boolean(program.data);

  return (
    <section>
      <Link className="back-link" to={`/patients/${id}`}>← К пациенту</Link>
      <div className="page-head">
        <h1>Назначение программы</h1>
        <p className="page-sub">{patient.data?.full_name}</p>
      </div>

      {error && <ErrorBox message={error} />}

      <ProgramEditor
        settings={settings}
        onChange={setSettings}
        onReset={() => setSettings(loadDefaultSettings())}
        onPrimary={submit}
        primaryLabel={assigned ? 'Переназначить' : 'Назначить'}
        busy={busy}
        busyLabel="Назначаем…"
        badge={assigned ? 'Назначена' : 'Доступна'}
        badgeActive={assigned}
        subtitle={`Настройки программы для ${patient.data?.full_name ?? 'пациента'}.`}
        showStartDate
        startDate={startDate}
        onStartDateChange={setStartDate}
      />
    </section>
  );
}
