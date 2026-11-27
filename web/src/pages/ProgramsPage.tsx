import { Link } from 'react-router-dom';
import {
  EXERCISE_OPTIONS,
  PROGRAM_DESCRIPTION,
  PROGRAM_TITLE,
  SLOTS,
  defaultSettings,
} from '../pilot/programSettings';

export function ProgramsPage() {
  const settings = defaultSettings();

  return (
    <section>
      <div className="page-head">
        <div className="page-head-row">
          <div>
            <h1>Программы реабилитации</h1>
            <p className="page-sub">
              Стандартная программа после инсульта и состав её комплексов.
            </p>
          </div>
          <Link className="btn btn-primary" to="/patients">
            К пациентам
          </Link>
        </div>
      </div>

      <div className="card">
        <h2>{PROGRAM_TITLE}</h2>
        <p className="cell-secondary">{PROGRAM_DESCRIPTION}</p>
        <p className="cell-secondary">
          Длительность: {settings.duration_days} дней. Каждый комплекс можно настроить при назначении
          программы пациенту.
        </p>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Комплекс</th>
              <th>Время</th>
              <th>Задания</th>
            </tr>
          </thead>
          <tbody>
            {SLOTS.map((slot) => (
              <tr key={slot.key}>
                <td>{slot.title}</td>
                <td className="cell-secondary">{slot.time}</td>
                <td>
                  {settings.complexes[slot.key].exercises
                    .map((item) => EXERCISE_OPTIONS.find((option) => option.id === item.exercise_id)?.name ?? item.name)
                    .join(', ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
