// Табы между хабом пациента и подстраницами.

import { NavLink } from 'react-router-dom';

export type PatientTab = 'overview' | 'program' | 'history' | 'progress';

const TABS: { key: PatientTab; label: string; path: (id: string) => string }[] = [
  { key: 'overview', label: 'Обзор', path: (id) => `/patients/${id}` },
  { key: 'program', label: 'Назначение', path: (id) => `/patients/${id}/program` },
  { key: 'history', label: 'История болезни', path: (id) => `/patients/${id}/history` },
  { key: 'progress', label: 'Выполнение', path: (id) => `/patients/${id}/progress` },
];

export function PageTabs({ patientId, active }: { patientId: string; active: PatientTab }) {
  return (
    <nav className="page-tabs" aria-label="Разделы пациента">
      {TABS.map((tab) => (
        <NavLink
          key={tab.key}
          to={tab.path(patientId)}
          className={`page-tab${tab.key === active ? ' page-tab--active' : ''}`}
          aria-current={tab.key === active ? 'page' : undefined}
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}