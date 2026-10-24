// Детали сессии: повторы, метрики ROM, события техники.

import { Link, useParams } from 'react-router-dom';
import { useApi, useAuth } from '../auth/AuthContext';
import { RepsTable } from '../components/RepsTable';
import { TechniqueTimeline } from '../components/TechniqueTimeline';
import {
  ErrorBox,
  Loading,
  ScoreChip,
  StatCard,
} from '../components/ui';
import { exerciseTitle } from '../lib/exercises';
import { formatDateTime, formatDuration, formatPercent } from '../lib/format';
import { useAsync } from '../lib/useAsync';

export function SessionPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const { role } = useAuth();
  const { data, loading, error } = useAsync(() => api.session(id), [api, id]);

  // Один экран для двух ролей: пациент возвращается к своим тренировкам,
  // врач — в карточку пациента.
  const backTo = role === 'patient' ? '/patient' : `/patients/${data?.patient_id ?? ''}`;
  const backLabel = role === 'patient' ? '← Мои тренировки' : '← К пациенту';

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;
  if (!data) return null;

  const { summary, reps, technique_events: techniqueEvents } = data;
  const avgRepMs =
    reps.length > 0
      ? reps.reduce((acc, r) => acc + (r.t_end_ms - r.t_start_ms), 0) /
        reps.length
      : null;

  return (
    <section>
      <Link className="back-link" to={backTo}>
        {backLabel}
      </Link>
      <div className="page-head">
        <h1>{exerciseTitle(data.exercise_id)}</h1>
        <p className="page-sub">
          {formatDateTime(data.started_at)} · {formatDuration(summary.duration_ms)} ·{' '}
          {data.device === 'android' ? 'Android-приложение' : 'веб-клиент'} ·{' '}
          {summary.summary_state === 'completed'
            ? 'сессия завершена'
            : 'сессия прервана'}
        </p>
      </div>

      <div className="stat-grid">
        <StatCard
          label="Повторы"
          value={summary.total_reps}
          sub={`зачтено ${summary.correct_reps}`}
        />
        <StatCard label="Корректность">
          <ScoreChip ratio={summary.correct_ratio} />
        </StatCard>
        <StatCard
          label="Качество трекинга"
          value={formatPercent(summary.tracked_ratio)}
          sub={`потерь позы: ${summary.tracking_lost_count}`}
        />
        <StatCard
          label="Средняя длительность повтора"
          value={avgRepMs === null ? '—' : formatDuration(avgRepMs)}
        />
      </div>

      <div className="card">
        <h2>Повторы</h2>
        <RepsTable exerciseId={data.exercise_id} reps={reps} />
      </div>

      <div className="card">
        <h2>События техники</h2>
        <TechniqueTimeline
          exerciseId={data.exercise_id}
          events={techniqueEvents}
        />
      </div>
    </section>
  );
}
