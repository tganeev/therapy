# Скриншоты форм «Виртуальный инструктор ЛФК»

Снято: **25.10.2026**, демо-режим (`http://localhost:5173`), Chromium 149 headless, viewport **1440×1000**, полная страница (если не указано иное).

Нумерация форм — по таблице форм в `web/README.md` (формы 1–14). Для форм с несколькими страницами/состояниями добавлены отдельные снимки (`04b`, `05b`, `06b`, `06c`, `07b`–`07d`, `08b`, `11b`, `11c`, `14b`). Дополнительно сняты служебные страницы врача и детали сессии.

Все изображения — PNG; файл `index.html` — галерея для быстрого просмотра.

| Файл | Форма | Что на снимке | Маршрут / состояние |
|---|---|---|---|
| `01-form-1-role-select.png` | Форма 1 | Выбор роли | `/` |
| `02-form-2-doctor-login.png` | Форма 2 | Вход врача | `/login` |
| `03-form-3-patient-login.png` | Форма 3 | Вход пациента | `/login/patient` |
| `04-form-4-patients-list.png` | Форма 4 | Список пациентов | `/patients` |
| `04b-form-4-patients-attention-filter.png` | Форма 4 | Список пациентов — фильтр | `/patients` |
| `05-form-5-patient-new.png` | Форма 5 | Новый пациент | `/patients/new` |
| `05b-form-5-patient-created.png` | Форма 5 | Пациент создан | `/patients/new` |
| `06-form-6-patient-overview.png` | Форма 6 | Обзор пациента | `/patients/p-anna` |
| `06b-form-6-patient-overview-no-sessions.png` | Форма 6 | Обзор пациента без сессий | `/patients/p-elena` |
| `06c-form-6-patient-overview-no-program.png` | Форма 6 | Обзор пациента без программы | `/patients/p-demo-...` |
| `07-form-7-program-assign.png` | Форма 7 | Назначение программы — верх | `/patients/p-anna/program` |
| `07b-form-7-program-assign-full.png` | Форма 7 | Назначение программы — вся страница | `/patients/p-anna/program` |
| `07c-form-7-program-empty.png` | Форма 7 | Назначение программы — пустая | `/patients/p-demo-.../program` |
| `07d-form-7-program-session-editor.png` | Форма 7 | Редактор занятия | `/patients/p-anna/program` |
| `08-form-8-medical-card.png` | Форма 8 | История болезни | `/patients/p-anna/history` |
| `08b-form-8-medical-card-edit.png` | Форма 8 | История болезни — редактирование | `/patients/p-anna/history` |
| `09-form-9-program-progress.png` | Форма 9 | Выполнение программы | `/patients/p-anna/progress` |
| `10-form-10-workout-details.png` | Форма 10 | Детали занятия | `/patients/p-anna/workouts/ps-p-anna-2026-10-23-1` |
| `11-form-11-patient-dashboard.png` | Форма 11 | Дашборд пациента | `/patient` |
| `11b-patient-calendar.png` | Форма 11 | Календарь пациента | `/patient/calendar` |
| `11c-patient-workouts-list.png` | Форма 11 | Список тренировок пациента | `/patient/workouts` |
| `12-form-12-patient-workout.png` | Форма 12 | Детали тренировки пациента | `/patient/workouts/ps-p-anna-2026-10-23-1` |
| `12b-patient-session-details.png` | Форма 12 | Детали сессии пациента | `/patient/sessions/<id>` |
| `13-form-13-workout-run.png` | Форма 13 | Экран выполнения | `/patient/run/ps-p-anna-2026-10-23-1` |
| `14-form-14-exercise-info.png` | Форма 14 | Описание упражнения | модальное окно из формы 7 |
| `14b-form-14-exercise-info-from-workout.png` | Форма 14 | Описание упражнения из формы 12 | модальное окно из формы 12 |
| `15-session-details.png` | Доп. | Детали сессии у врача | `/sessions/<id>` |
| `service-01-schedule.png` | Сервис | Расписание врача | `/schedule` |
| `service-02-calendar.png` | Сервис | Календарь врача | `/calendar` |
| `service-03-messages.png` | Сервис | Сообщения | `/messages` |
| `service-04-settings.png` | Сервис | Настройки | `/settings` |
| `service-05-about.png` | Сервис | О системе | `/about` |
| `service-06-not-found.png` | Сервис | Страница не найдена | `/no-such-page` |

## Примечания

- `07-form-7-program-assign.png` — только первый экран (1440×1000); `07b-form-7-program-assign-full.png` — вся страница (1440×7665).
- `07d-form-7-program-session-editor.png` — фрагмент страницы формы 7 (карточка занятия), а не отдельный маршрут.
- Скриншоты формы 14 (`14`, `14b`) — модальные окна, сняты в границах viewport.
- В демо-режиме изменения (созданный пациент, пароль) живут до перезагрузки; снимки `05`, `05b`, `06c`, `07c` сделаны в одной сессии.
