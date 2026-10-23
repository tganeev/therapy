// Календарь тренировок пациента (отдельный экран).

import { useMemo, useState } from 'react';
import { useAuth, useApi } from '../auth/AuthContext';
import { MonthCalendar, type CalendarMark } from '../components/MonthCalendar';
import { ErrorBox, Loading } from '../components/ui';
import { formatDate } from '../lib/format';
import { useAsync } from '../lib/useAsync';

export function PatientCalendarPage() {
  const { patientId } = useAuth();
  const api = useApi();
  const { data, loading, error } = useAsync(
    () => (patientId ? api.workouts(patientId) : Promise.resolve([])),
    [api, patientId],
  );
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });

  const marks = useMemo(() => {
    const map = new Map<string, CalendarMark[]>();
    for (const workout of data ?? []) {
      map.set(workout.date, [
        ...(map.get(workout.date) ?? []),
        {
          symbol: workout.status === 'done' ? '✓' : '●',
          tone: workout.status === 'done' ? 'good' : 'accent',
          title: `${formatDate(workout.date)} · ${workout.time_of_day.slice(0, 5)}`,
        },
      ]);
    }
    return map;
  }, [data]);

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} />;

  return (
    <section>
      <div className="page-head">
        <h1>Календарь тренировок</h1>
        <p className="page-sub">● назначено, ✓ выполнено</p>
      </div>
      <div className="card">
        <MonthCalendar
          year={month.year}
          month={month.month}
          onChangeMonth={setMonth}
          marks={marks}
        />
      </div>
    </section>
  );
}
