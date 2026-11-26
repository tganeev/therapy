# Pilot API: мелкая моторика

Контракт для ветки `tft`. Базовый путь — `/api/v1`, авторизация та же:
`Authorization: Bearer <JWT>`.

Frontend: `web/src/pilot/live.ts`. Демо: `web/src/pilot/demo.ts`.

## GET `/doctor/patients`

Список пациентов.

```json
[
  {
    "id": "a0e96711-...",
    "full_name": "kindanna",
    "login": "kindanna",
    "today_completed": 1,
    "program": {
      "title": "Мелкая моторика",
      "assigned_at": "2026-11-12"
    }
  }
]
```

- `today_completed` — 0..2: сколько комплексов выполнено сегодня.
- `program` — `null`, если программа не назначена.

## Карточка пациента

Отдельный `GET /doctor/patients/{patient_id}` не обязателен: фронт берёт
пациента из списка `GET /doctor/patients` и запрашивает только сессии.

## GET `/doctor/patients/suggest-login`

Осмысленный логин из двух слов для кнопки «Сгенерировать»:

```json
{ "login": "kindstep" }
```

## POST `/doctor/patients`

```json
{
  "login": "kindstep",
  "password": "необязательно"
}
```

Если `password` пустой/не передан — backend генерирует пароль (12 символов).
`full_name` пациента совпадает с логином.

Ответ:

```json
{
  "id": "a0e96711-...",
  "login": "kindstep",
  "role": "patient",
  "initial_password": "A8x2mPq7"
}
```

`initial_password` показывается один раз.

## POST `/doctor/patients/{patient_id}/assign-program`

```json
{
  "start_date": "2026-11-12"
}
```

Backend разворачивает программу на 7 дней: на каждый день утренний и вечерний
комплексы по 6 упражнений. Ответ — `201`/`200` или `204`.

## GET `/doctor/patients/{patient_id}/sessions?from=YYYY-MM-DD&to=YYYY-MM-DD`

История выполнения за период, включая запланированные и пропущенные комплексы.

```json
[
  {
    "id": "session-uuid",
    "date": "2026-11-12",
    "slot": "morning",
    "status": "COMPLETED",
    "duration_seconds": 750,
    "systolic": 120,
    "diastolic": 80,
    "pulse": 75,
    "reps_done": 74,
    "reps_plan": 74
  },
  {
    "id": "planned-uuid",
    "date": "2026-11-12",
    "slot": "evening",
    "status": "PENDING",
    "duration_seconds": null,
    "systolic": null,
    "diastolic": null,
    "pulse": null,
    "reps_done": null,
    "reps_plan": 74
  }
]
```

- `slot`: `morning` | `evening` (также принимаются `Утро`/`Вечер`).
- `status`: `COMPLETED` | `PENDING`.
- `date`: `YYYY-MM-DD`.
- `duration_seconds`: целое число секунд; для `PENDING` — `null`.
- `from`/`to` включительно.

## Ошибки

```json
{ "detail": "Пациент не найден" }
```

- `401` — нет/просрочен JWT;
- `403` — роль не `doctor`;
- `404` — пациент не найден;
- `409` — логин уже занят;
- `422` — невалидное тело.

## CORS

Если фронт и API на одном origin (Nginx `/api`), CORS не нужен.
Если на разных — добавить origin фронта в `CORS_ORIGINS`.

## Что остаётся вне пилота

Старые эндпоинты `GET /doctor/patients` с агрегатами, `program`, `workouts`,
медкарта, отзывы и загрузка сессий в этом контракте не участвуют.
