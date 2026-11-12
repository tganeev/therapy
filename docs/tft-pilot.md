# Ветка `tft`: пилот мелкой моторики

Упрощённый кабинет врача вместо демо-аналитики.

## Вход

- `/` → `/patients`; без токена → `/login`.
- Демо-врач: `demo@lfk.local / demo123`.
- После входа: `/patients`.

## Экраны

| Путь | Назначение |
|---|---|
| `/patients` | ФИО, e-mail, «Прогресс сегодня» `N/2`, кнопка добавления |
| `/patients/new` | ФИО, e-mail, пароль/«Сгенерировать» |
| `/patients/:id` | шапка с программой, календарь месяца, история |
| `/patients/:id/program` | дата старта и назначение на 7 дней |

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
- `POST /doctor/patients/{id}/assign-program`;
- `GET /doctor/patients/{id}/sessions?from&to`.

Live включается `VITE_API_BASE`; без него работает демо-адаптер
`web/src/pilot/demo.ts` на localStorage.

## Проверки

```bash
cd web
npm test
npm run build
```

169 тестов, включая `formatDuration`.
