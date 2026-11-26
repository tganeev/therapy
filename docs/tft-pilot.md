# Ветка `tft`: пилот реабилитации после инсульта

Упрощённый кабинет врача вместо демо-аналитики.

## Вход

- `/` → `/patients`; без токена → `/login`.
- Врач: `admin / admin`.
- После входа: `/patients`.

## Экраны

| Путь | Назначение |
|---|---|
| `/patients` | Логин, «Прогресс сегодня» `N/1..3`, кнопка добавления |
| `/patients/new` | Логин/«Сгенерировать», пароль/«Сгенерировать» |
| `/patients/:id` | шапка с программой, календарь месяца, история с процентом выполнения |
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

182 теста, включая настройки комплексов и `formatDuration`.
