import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { isDemoMode } from '../api';
import { usePrototype } from './store';
import { PrototypeLogin } from './PrototypeLogin';
import './prototype.css';

export function PrototypeLayout() {
  const { reset } = usePrototype();
  const { token, role } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isPatient = location.pathname.startsWith('/prototype/patient');

  if (!isDemoMode && !token) return <PrototypeLogin />;
  if (!isDemoMode && role !== 'doctor') {
    return <div style={{ padding: 30 }}>Для прототипа нужен вход врача. <a href="/login">Сменить пользователя</a></div>;
  }

  return (
    <div className="proto-app">
      <aside className="proto-side">
        <div className="proto-side-brand">
          Виртуальный инструктор ЛФК
          <small>Прототип · demo</small>
        </div>

        {isPatient ? (
          <>
            <NavLink end className={({ isActive }) => `proto-nav${isActive ? ' active' : ''}`} to="/prototype/patient">
              🏠 Мои тренировки
            </NavLink>
            <NavLink className={({ isActive }) => `proto-nav${isActive ? ' active' : ''}`} to="/prototype/patient/progress">
              📈 Мой прогресс
            </NavLink>
          </>
        ) : (
          <>
            <NavLink className={({ isActive }) => `proto-nav${isActive ? ' active' : ''}`} to="/prototype/patients">
              👥 Пациенты
            </NavLink>
            <NavLink className={({ isActive }) => `proto-nav${isActive ? ' active' : ''}`} to="/prototype/schedule">
              🗓 Расписание
            </NavLink>
          </>
        )}

        <div className="proto-side-foot">
          <Link className="proto-nav" to="/prototype/patients">← В кабинет врача</Link>
          <Link className="proto-nav" to="/prototype/patient">→ В кабинет пациента</Link>
          <button
            type="button"
            className="proto-nav"
            style={{ border: 0, background: 'transparent', width: '100%', textAlign: 'left', cursor: 'pointer' }}
            onClick={() => {
              if (window.confirm('Сбросить демо-данные прототипа?')) {
                reset();
                navigate('/prototype/patients');
              }
            }}
          >
            ↺ Сбросить демо
          </button>
          <Link className="proto-nav" to="/">Выйти в приложение</Link>
          <div className="proto-side-note">Данные хранятся в localStorage браузера.</div>
        </div>
      </aside>

      <main className="proto-main">
        <div className="proto-top">
          <div className="proto-top-left">
            <span className="proto-demo">{isDemoMode ? 'Демо-данные' : 'Live API'}</span>
            <span>{isDemoMode ? 'Сквозной сценарий врач → пациент' : 'Данные с сервера'}</span>
          </div>
          <div className="proto-role">
            <Link className={!isPatient ? 'active' : ''} to="/prototype/patients">Врач</Link>
            <Link className={isPatient ? 'active' : ''} to="/prototype/patient">Пациент</Link>
          </div>
        </div>
        <div className="proto-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
