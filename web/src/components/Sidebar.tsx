// Боковая навигация с иконками (общий каркас форм 1–14).
// Свёрнутое состояние хранится в localStorage; на узких экранах —
// горизонтальная полоса иконок.

import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

const STORAGE_KEY = 'lfk-sidebar-collapsed';

export interface SidebarItem {
  to: string;
  icon: string;
  label: string;
  /** Совпадение только по точному пути (для «главной»). */
  end?: boolean;
}

/** Пункты меню врача. */
export const DOCTOR_ITEMS: SidebarItem[] = [
  { to: '/patients', icon: '🏠', label: 'Пациенты', end: true },
  { to: '/schedule', icon: '📋', label: 'Расписание' },
  { to: '/calendar', icon: '📅', label: 'Календарь' },
  { to: '/messages', icon: '💬', label: 'Сообщения' },
  { to: '/settings', icon: '⚙️', label: 'Настройки' },
  { to: '/about', icon: 'ℹ️', label: 'О системе' },
];

/** Пункты меню пациента. */
export const PATIENT_ITEMS: SidebarItem[] = [
  { to: '/patient', icon: '🏠', label: 'Мои тренировки', end: true },
  { to: '/patient/workouts', icon: '📋', label: 'Список тренировок' },
  { to: '/patient/calendar', icon: '📅', label: 'Календарь' },
];

export function Sidebar() {
  const navigate = useNavigate();
  const { logout, role } = useAuth();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // приватный режим — просто не запоминаем
    }
  }, [collapsed]);

  const items = role === 'patient' ? PATIENT_ITEMS : DOCTOR_ITEMS;

  return (
    <aside className={`sidebar${collapsed ? ' sidebar--collapsed' : ''}`}>
      <button
        type="button"
        className="sidebar-item sidebar-toggle"
        onClick={() => setCollapsed((value) => !value)}
        aria-label={collapsed ? 'Развернуть меню' : 'Свернуть меню'}
        title={collapsed ? 'Развернуть меню' : 'Свернуть меню'}
      >
        <span className="sidebar-icon" aria-hidden="true">
          {collapsed ? '↓' : '↑'}
        </span>
        <span className="sidebar-label">Свернуть</span>
      </button>

      <nav className="sidebar-nav" aria-label="Основное меню">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `sidebar-item${isActive ? ' sidebar-item--active' : ''}`
            }
            title={item.label}
          >
            <span className="sidebar-icon" aria-hidden="true">
              {item.icon}
            </span>
            <span className="sidebar-label">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <button
        type="button"
        className="sidebar-item sidebar-exit"
        onClick={() => {
          logout();
          // Пациента возвращаем на его форму входа, а не на врачебную.
          navigate(role === 'patient' ? '/login/patient' : '/login');
        }}
        title="Выйти"
      >
        <span className="sidebar-icon" aria-hidden="true">
          →
        </span>
        <span className="sidebar-label">Выйти</span>
      </button>
    </aside>
  );
}