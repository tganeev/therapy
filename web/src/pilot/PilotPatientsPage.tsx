import { Link, useNavigate } from 'react-router-dom';
import { EmptyState, ErrorBox, Loading } from '../components/ui';
import { useAsync } from '../lib/useAsync';
import { usePilotApi } from './usePilotApi';

export function PilotPatientsPage() {
  const api = usePilotApi();
  const navigate = useNavigate();
  const { data, loading, error } = useAsync(() => api.patients(), [api]);

  return (
    <section>
      <div className="page-head">
        <div className="page-head-row">
          <div>
            <h1>Пациенты</h1>
            <p className="page-sub">
              Реабилитация после инсульта: утренний, дневной и вечерний комплексы упражнений.
            </p>
          </div>
          <Link className="btn btn-primary" to="/patients/new">
            + Добавить пациента
          </Link>
        </div>
      </div>

      {loading && <Loading />}
      {error && <ErrorBox message={error} />}

      {data && data.length > 0 && (
        <div className="table-wrap">
          <table className="table table-clickable">
            <thead>
              <tr>
                <th>Пациент</th>
                <th>Логин</th>
                <th>Прогресс сегодня</th>
              </tr>
            </thead>
            <tbody>
              {data.map((patient) => (
                <tr
                  key={patient.id}
                  onClick={() => navigate(`/patients/${patient.id}`)}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(`/patients/${patient.id}`);
                    }
                  }}
                >
                  <td>
                    <span className="cell-primary">{patient.full_name}</span>
                  </td>
                  <td className="cell-secondary">{patient.login}</td>
                  <td>
                    <span
                      className={`pilot-progress${patient.today_total > 0 && patient.today_completed >= patient.today_total ? ' pilot-progress--done' : ''}`}
                    >
                      {patient.today_completed}/{patient.today_total || 3}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.length === 0 && (
        <EmptyState
          title="Пациентов пока нет"
          hint="Добавьте первого пациента и назначьте ему программу."
        />
      )}
    </section>
  );
}
