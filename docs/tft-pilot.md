# Ветка `tft`: пилот реабилитации после инсульта

Упрощённый кабинет врача вместо демо-аналитики.

## Вход

- `/` → `/patients`; без токена → `/login`.
- Врач: `admin / admin`.
- После входа: `/patients`.

## Экраны

| Путь | Назначение |
|---|---|
| `/patients` | таблица пациентов: программа, статус (`Назначена`/`Установлена`/`В процессе`/`Выполнена`), strike, пропуски, процент выполнения; кнопка добавления |
| `/patients/new` | Логин/«Сгенерировать», пароль/«Сгенерировать» |
| `/patients/:id` | шапка с программой, график времени/давления и пульса, история с процентом выполнения, кнопка «Сбросить пароль» |
| `/patients/:id/program` | карточка программы, детали и настройки комплексов Утро/День/Вечер |

## Что скрыто

- `/patients/:id/history`;
- `/patients/:id/progress`;
- `/patients/:id/workouts/:plannedId`;
- `/messages`;
- старые «Расписание» и «Календарь» врача;
- камера `/patient/run/*` — только в демо-режиме.

## API

Контракт: [`pilot-api.md`](pilot-api.md).

- `GET /doctor/patients`;
- `POST /doctor/patients`;
- `POST /doctor/patients/{id}/reset-password`;
- `POST /doctor/patients/{id}/assign-program`;
- `GET /doctor/patients/{id}/sessions?from&to`;
- `POST /patient/program/install` — мобильная отметка установки программы;
- `POST /patient/sessions` — мобильная загрузка времени выполнения комплекса.

Live включается `VITE_API_BASE`; без него работает демо-адаптер
`web/src/pilot/demo.ts` на localStorage.

## Проверки

```bash
cd web
npm test
npm run build
```

185 тестов, включая настройки комплексов, `formatDuration` и данные графика.
