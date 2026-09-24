import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function Layout() {
  const { fullName, logout, isDemoMode } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <a className="brand" href="/patients">
            <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden="true">
              <rect x="2" y="2" width="60" height="60" rx="14" fill="#0f766e" />
              <path d="M29 14h6v11h11v6H35v19h-6V31H18v-6h11z" fill="#fff" />
            </svg>
            <span className="brand-text">
              Виртуальный инструктор ЛФК
              <small>Кабинет врача</small>
            </span>
          </a>
          <div className="app-header-right">
            {isDemoMode && (
              <span className="demo-chip" title="Данные сгенерированы из golden-фикстур эталонного движка">
                Демо-данные
              </span>
            )}
            {fullName && (
              <>
                <span className="user-name" title={fullName}>
                  {fullName}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                >
                  Выйти
                </button>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
      <footer className="app-footer">
        Исследовательский прототип. Не является медицинским изделием, не ставит
        диагнозов и не заменяет очную консультацию специалиста.
      </footer>
    </div>
  );
}
