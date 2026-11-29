// Служебный раздел «Настройки»: профиль пользователя и режим интерфейса.

import { useEffect, useState } from 'react';
import { useApi, useAuth } from '../auth/AuthContext';
import { applyTheme, loadTheme, saveTheme, type ThemeName } from '../theme';

export function SettingsPage() {
  const { fullName, role, isDemoMode } = useAuth();
  const api = useApi();
  const [theme, setTheme] = useState<ThemeName>(loadTheme);
  const [onlyCurrentDate, setOnlyCurrentDate] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.appSettings()
      .then((settings) => {
        if (!cancelled) setOnlyCurrentDate(settings.only_current_date);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSettingsError(
            err instanceof Error ? err.message : 'Не удалось загрузить настройки',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  function changeTheme(next: ThemeName) {
    setTheme(next);
    saveTheme(next);
    applyTheme(next);
  }

  async function changeOnlyCurrentDate(value: boolean) {
    const previous = onlyCurrentDate;
    setOnlyCurrentDate(value);
    setSettingsError(null);
    setSavingSettings(true);
    try {
      const saved = await api.updateAppSettings({ only_current_date: value });
      setOnlyCurrentDate(saved.only_current_date);
    } catch (err) {
      setOnlyCurrentDate(previous);
      setSettingsError(
        err instanceof Error ? err.message : 'Не удалось сохранить настройку',
      );
    } finally {
      setSavingSettings(false);
    }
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
        <h2>Выполнение упражнений</h2>
        <label className="field">
          <span>
            Разрешить пользователю выполнять упражнения только за текущую дату
          </span>
          <select
            value={onlyCurrentDate ? 'yes' : 'no'}
            disabled={savingSettings}
            onChange={(event) => changeOnlyCurrentDate(event.target.value === 'yes')}
          >
            <option value="yes">Да</option>
            <option value="no">Нет</option>
          </select>
        </label>
        {settingsError && <div className="error-box">{settingsError}</div>}
        <p className="card-note">
          При ответе «нет» пациент сможет открывать прошлые и будущие даты в
          календаре мобильного приложения.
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