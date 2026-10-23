// Список пациентов: последняя сессия, корректность, выполнение программы.

import { Link } from 'react-router-dom';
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
        <div className="page-head-row">
          <div>
            <h1>Пациенты</h1>
            <p className="page-sub">
              Динамика домашних тренировок: повторы, корректность и выполнение
              программы.
            </p>
          </div>
          <Link className="btn btn-primary" to="/patients/new">
            + Новый пациент
          </Link>
        </div>
      </div>
      {data && data.length > 0 && (
        <p className="card-note">
          Всего пациентов: {data.length}. ⚠ — нет занятий более 7 дней при
          активной программе.
        </p>
      )}
      {loading && <Loading />}
      {error && <ErrorBox message={error} />}
      {data &&
        (data.length === 0 ? (
          <EmptyState
            title="Пациентов пока нет"
            hint="Создайте первого пациента кнопкой «Новый пациент», затем назначьте ему программу."
          />
        ) : (
          <PatientsTable rows={data} />
        ))}
    </section>
  );
}
