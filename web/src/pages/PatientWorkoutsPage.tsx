// Список всех тренировок пациента по датам.

import { useMemo } from 'react';
import { useAuth, useApi } from '../auth/AuthContext';
import { WorkoutCard } from '../components/WorkoutCard';
import { EmptyState, ErrorBox, Loading } from '../components/ui';
import { formatDate } from '../lib/format';
import { useAsync } from '../lib/useAsync';

export function PatientWorkoutsPage() {
  const { patientId } = useAuth();
  const api = useApi();
  const { data, loading, error } = useAsync(
    () => (patientId ? api.workouts(patientId) : Promise.resolve([])),
    [api, patientId],
  );

  const groups = useMemo(() => {
    const map = new Map<string, typeof data>();
    for (const workout of data ?? []) {
      const list = map.get(workout.date) ?? [];
      list.push(workout);
      map.set(workout.date, list);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [data]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;

  return (
    <section>
      <div className="page-head">
        <h1>Все тренировки</h1>
        <p className="page-sub">Список занятий, назначенных врачом.</p>
      </div>
      {groups.length === 0 ? (
        <EmptyState title="Тренировок пока нет" />
      ) : (
        groups.map(([date, list]) => (
          <div key={date}>
            <h2>{formatDate(date)}</h2>
            {(list ?? []).map((workout) => (
              <WorkoutCard
                key={workout.planned_id}
                workout={workout}
                to={`/patient/workouts/${workout.planned_id}`}
                showTitle={false}
              />
            ))}
          </div>
        ))
      )}
    </section>
  );
}
