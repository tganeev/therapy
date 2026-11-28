// Служебный раздел «Настройки»: профиль пользователя и режим интерфейса.

import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { applyTheme, loadTheme, saveTheme, type ThemeName } from '../theme';

export function SettingsPage() {
  const { fullName, role, isDemoMode } = useAuth();
  const [theme, setTheme] = useState<ThemeName>(loadTheme);

  function changeTheme(next: ThemeName) {
    setTheme(next);
    saveTheme(next);
    applyTheme(next);
  }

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
        <h2>Тема оформления</h2>
        <label className="field">
          <span>Цветовая тема сайта</span>
          <select
            value={theme}
            onChange={(event) => changeTheme(event.target.value as ThemeName)}
          >
            <option value="default">По умолчанию</option>
            <option value="violet">Фиолетово-белый</option>
          </select>
        </label>
        <p className="card-note">Выбор темы сохраняется в этом браузере.</p>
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