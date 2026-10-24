// Форма 11. Дашборд пациента: календарь тренировок и список занятий.

import { useMemo, useState } from 'react';
import { useAuth, useApi } from '../auth/AuthContext';
import { MonthCalendar, type CalendarMark } from '../components/MonthCalendar';
import { WorkoutCard } from '../components/WorkoutCard';
import { EmptyState, ErrorBox, Loading } from '../components/ui';
import { useAsync } from '../lib/useAsync';
import { workoutTotals } from '../lib/workouts';

export function PatientDashboardPage() {
  const { patientId, fullName } = useAuth();
  const api = useApi();
  const { data, loading, error } = useAsync(
    () => (patientId ? api.workouts(patientId) : Promise.resolve([])),
    [api, patientId],
  );
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });

  const workouts = data ?? [];
  const totals = workoutTotals(workouts);

  const marks = useMemo(() => {
    const map = new Map<string, CalendarMark[]>();
    for (const workout of workouts) {
      const done = workout.status === 'done';
      const partial = workout.status === 'partial';
      map.set(workout.date, [
        ...(map.get(workout.date) ?? []),
        {
          symbol: done ? '✓' : partial ? '◐' : '●',
          tone: done ? 'good' : partial ? 'warn' : 'accent',
          title: `${workout.time_of_day.slice(0, 5)} · ${workout.title}`,
        },
      ]);
    }
    return map;
  }, [workouts]);

  if (!patientId) return <ErrorBox message="Профиль пациента не найден" />;
  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;

  const upcoming = workouts.filter((w) => w.status === 'future').slice(0, 3);
  const recent = [...workouts]
    .filter((w) => w.status !== 'future')
    .reverse()
    .slice(0, 8);

  return (
    <section>
      <div className="page-head">
        <h1>Мои тренировки</h1>
        <p className="page-sub">
          {fullName ? `${fullName} · ` : ''}Продолжайте повышать уровень здоровья
        </p>
      </div>

      <div className="card">
        <MonthCalendar
          year={month.year}
          month={month.month}
          onChangeMonth={setMonth}
          marks={marks}
          footer={
            <>
              <span>● — назначена тренировка</span>
              <span>✓ — выполнена</span>
              <span>◐ — выполнена частично</span>
            </>
          }
        />
      </div>

      <p className="card-note">
        Выполнено {totals.done} из {totals.total} тренировок · {totals.minutes}{' '}
        минут · {totals.reps} повторов
      </p>

      {upcoming.length > 0 && (
        <>
          <h2>Ближайшие тренировки</h2>
          {upcoming.map((workout) => (
            <WorkoutCard
              key={workout.planned_id}
              workout={workout}
              to={`/patient/workouts/${workout.planned_id}`}
            />
          ))}
        </>
      )}

      <h2>Прошедшие тренировки</h2>
      {recent.length === 0 ? (
        <EmptyState
          title="Тренировок пока нет"
          hint="Как только врач назначит программу, здесь появится расписание."
        />
      ) : (
        recent.map((workout) => (
          <WorkoutCard
            key={workout.planned_id}
            workout={workout}
            to={`/patient/workouts/${workout.planned_id}`}
          />
        ))
      )}
    </section>
  );
}
