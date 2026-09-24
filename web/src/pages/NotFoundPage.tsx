import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <section className="not-found">
      <h1>Страница не найдена</h1>
      <p>
        Вернуться к <Link to="/patients">списку пациентов</Link>.
      </p>
    </section>
  );
}
