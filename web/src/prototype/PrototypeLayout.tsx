import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { usePrototype } from './store';
import { usePrototypeMode } from './mode';
import { PrototypeLogin } from './PrototypeLogin';
import './prototype.css';

export function PrototypeLayout() {
  const { reset } = usePrototype();
  const { token, role } = useAuth();
  const { mode, canLive, setMode } = usePrototypeMode();
  const location = useLocation();
  const navigate = useNavigate();
  const isPatient = location.pathname.startsWith('/prototype/patient');

  if (mode === 'live' && !token) return <PrototypeLogin onDemo={() => setMode('demo')} />;
  if (mode === 'live' && role !== 'doctor') {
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
          <Link className="proto-nav" to="/legacy">← Старый кабинет</Link>
          <div className="proto-side-note">Данные хранятся в localStorage браузера.</div>
        </div>
      </aside>

      <main className="proto-main">
        <div className="proto-top">
          <div className="proto-top-left">
            <span className="proto-demo">{mode === 'live' ? 'Live API' : 'Демо-данные'}</span>
            <span>{mode === 'live' ? 'Данные с сервера' : 'Сквозной сценарий врач → пациент'}</span>
          </div>
          <div className="proto-role">
            {canLive && (
              <>
                <button type="button" className={mode === 'demo' ? 'active' : ''} onClick={() => setMode('demo')}>Демо</button>
                <button type="button" className={mode === 'live' ? 'active' : ''} onClick={() => setMode('live')}>Live API</button>
              </>
            )}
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
