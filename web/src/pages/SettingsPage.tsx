// Служебный раздел «Настройки»: профиль пользователя и режим интерфейса.

import { useAuth } from '../auth/AuthContext';

export function SettingsPage() {
  const { fullName, role, isDemoMode } = useAuth();

  return (
    <section>
      <div className="page-head">
        <h1>Настройки</h1>
        <p className="page-sub">Профиль и параметры демонстрационного режима.</p>
      </div>

      <div className="card">
        <h2>Профиль</h2>
        <div className="medical-grid">
          <label className="field">
            <span>Учетная запись</span>
            <input type="text" value={fullName ?? ''} readOnly />
          </label>
          <label className="field">
            <span>Роль</span>
            <input
              type="text"
              value={role === 'patient' ? 'Пациент' : 'Врач'}
              readOnly
            />
          </label>
        </div>
        <p className="card-note">
          Данные профиля в прототипе не редактируются: они приходят из учётной
          записи.
        </p>
      </div>

      <div className="card">
        <h2>Интерфейс</h2>
        <p className="muted-note">
          Боковое меню сворачивается кнопкой «↑» — состояние запоминается в
          браузере. На узких экранах меню превращается в горизонтальную полосу
          иконок.
        </p>
        <p className="muted-note">
          Режим данных:{' '}
          <strong>{isDemoMode ? 'демонстрационный' : 'боевой (API)'}</strong>.
          {isDemoMode
            ? ' Изменения (пациенты, программы, медкарты, отзывы) живут только до перезагрузки страницы.'
            : ' Изменения сохраняются на сервере.'}
        </p>
      </div>
    </section>
  );
}