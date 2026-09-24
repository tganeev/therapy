// Список пациентов: последняя сессия, корректность, выполнение программы.

import { useApi } from '../auth/AuthContext';
import { PatientsTable } from '../components/PatientsTable';
import { EmptyState, ErrorBox, Loading } from '../components/ui';
import { useAsync } from '../lib/useAsync';

export function PatientsPage() {
  const api = useApi();
  const { data, loading, error } = useAsync(() => api.patients(), [api]);

  return (
    <section>
      <div className="page-head">
        <h1>Пациенты</h1>
        <p className="page-sub">
          Динамика домашних тренировок: повторы, корректность и выполнение
          программы.
        </p>
      </div>
      {loading && <Loading />}
      {error && <ErrorBox message={error} />}
      {data &&
        (data.length === 0 ? (
          <EmptyState
            title="Пациентов пока нет"
            hint="Назначьте программу пациенту в Android-приложении, и он появится здесь."
          />
        ) : (
          <PatientsTable rows={data} />
        ))}
    </section>
  );
}
