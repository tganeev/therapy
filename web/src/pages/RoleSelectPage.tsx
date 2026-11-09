// Форма 1. Выбор роли: врач или пациент.

import { Link } from 'react-router-dom';

export function RoleSelectPage() {
  return (
    <div className="role-page">
      <svg className="role-logo" viewBox="0 0 64 64" aria-hidden="true">
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#0f766e" />
        <path d="M29 14h6v11h11v6H35v19h-6V31H18v-6h11z" fill="#fff" />
      </svg>
      <h1 className="role-title">Виртуальный инструктор ЛФК</h1>

      <div className="role-cards">
        <div className="role-card">
          <div className="role-card-head">
            <span aria-hidden="true">👨‍⚕️</span> Врач
          </div>
          <p className="role-card-desc">
            Кабинет врача: пациенты, программы, аналитика
          </p>
          <Link className="btn btn-primary" to="/login">
            Войти как врач
          </Link>
        </div>

        <div className="role-card">
          <div className="role-card-head">
            <span aria-hidden="true">🧑</span> Пациент
          </div>
          <p className="role-card-desc">
            Тренировки: расписание, выполнение
          </p>
          <Link className="btn btn-ghost" to="/login/patient">
            Войти как пациент
          </Link>
        </div>
      </div>

      <p className="role-proto-link">
        <Link className="btn btn-ghost" to="/prototype">
          Открыть сквозной прототип
        </Link>
      </p>

      <p className="login-disclaimer">
        Исследовательский прототип. Не является медицинским изделием, не ставит
        диагнозов и не заменяет очную консультацию специалиста.
      </p>
    </div>
  );
}