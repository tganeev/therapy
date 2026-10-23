// Каркас приложения: сайдбар + шапка + контент (общий для врача и пациента).

import { Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const { fullName, isDemoMode, role } = useAuth();

  return (
    <div className="app-shell app-shell--sidebar">
      <Sidebar />
      <div className="app-body">
        <header className="app-header">
          <div className="app-header-inner">
            <span className="brand-text">
              Виртуальный инструктор ЛФК
              <small>{role === 'patient' ? 'Тренировки' : 'Кабинет врача'}</small>
            </span>
            <div className="app-header-right">
              {isDemoMode && (
                <span
                  className="demo-chip"
                  title="Данные сгенерированы из golden-фикстур эталонного движка"
                >
                  Демо-данные
                </span>
              )}
              {fullName && (
                <span className="user-name" title={fullName}>
                  {fullName}
                </span>
              )}
            </div>
          </div>
        </header>
        <main className="app-main">
          <Outlet />
        </main>
        <footer className="app-footer">
          Исследовательский прототип. Не является медицинским изделием, не
          ставит диагнозов и не заменяет очную консультацию специалиста.
        </footer>
      </div>
    </div>
  );
}