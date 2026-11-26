# Pilot API: реабилитация после инсульта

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
    "today_total": 3,
    "program_completion": 0.42,
    "program": {
      "title": "Реабилитация после инсульта",
      "assigned_at": "2026-11-12"
    }
  }
]
```

- `today_completed` — сколько комплексов выполнено сегодня.
- `today_total` — сколько комплексов запланировано на сегодня (1..3).
- `program_completion` — доля выполненных занятий от даты назначения; `null`,
  если прошедших занятий ещё нет.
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
  "start_date": "2026-11-12",
  "settings": {
    "duration_days": 120,
    "complexes": {
      "morning": {
        "enabled": true,
        "exercises": [
          {
            "exercise_id": "ex1",
            "name": "Сжатие кулака",
            "sets": 2,
            "reps": 5,
            "rest_seconds": 10,
            "difficulty": "MEDIUM",
            "use_custom_thresholds": false,
            "custom_thresholds": {
              "gesture_stable_ms": 300,
              "extension_ratio": 1.2,
              "fan_open_ratio": 1.7,
              "fan_close_ratio": 1.52,
              "claw_fist_ratio": 0.9,
              "claw_straight_ratio": 1.8,
              "thumb_touch_distance": 0.05,
              "piano_touch_distance": 0.025,
              "wall_stable_frames": 6,
              "wall_lift_delta": 0.04,
              "wall_thumb_delta": 0.1,
              "wall_release_delta": 0.02,
              "wall_thumb_release_delta": 0.05,
              "wall_down_delta": 0.05
            }
          }
        ]
      },
      "day": { "enabled": true, "exercises": [] },
      "evening": { "enabled": false, "exercises": [] }
    }
  }
}
```

- `complexes` содержит три ключа: `morning`, `day`, `evening`.
- Хотя бы один комплекс должен быть `enabled`; в каждом включённом комплексе
  должно быть хотя бы одно упражнение.
- В `exercises` комплекса можно передать любое подмножество `ex1`…`ex6` без
  повторов. Порядок упражнений задаётся входом.
- Для совместимости принимается старый формат с верхнеуровневым `exercises` —
  тогда все три комплекса включаются с этим набором упражнений; пропущенные
  поля упражнения берутся из настроек по умолчанию.
- Диапазоны: `duration_days` 1..365, `sets` 1..20, `reps` 1..50,
  `rest_seconds` 0..300, `difficulty` — `EASY` | `MEDIUM` | `HARD`.
- При `use_custom_thresholds: false` пороги берутся из пресета сложности, как в
  мобильном приложении.

Backend разворачивает ровно `duration_days` дней и только включённые комплексы.
Время комплексов: `morning` 08:00, `day` 13:00, `evening` 19:00.
Ответ — `204`.

Настройки сохраняются в `program_assignments.settings` и возвращаются в
`GET /doctor/patients/{patient_id}/program` внутри `assignment.settings`.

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
    "reps_done": 60,
    "reps_plan": 60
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
    "reps_plan": 60
  }
]
```

- `slot`: `morning` | `day` | `evening` (также принимаются `Утро`/`День`/`Вечер`).
- `status`: `COMPLETED` | `PENDING`.
- `date`: `YYYY-MM-DD`.
- `duration_seconds`: целое число секунд; для `PENDING` — `null`.
- `reps_plan`: сумма `sets × reps` по упражнениям комплекса; по умолчанию 60.
- `from`/`to` включительно.

В вебе вместо «Повторений» показывается процент `reps_done / reps_plan`.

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

Старые эндпоинты `GET /doctor/patients` с агрегатами, `workouts`, медкарта,
отзывы и загрузка сессий в этом контракте не участвуют.
`GET /doctor/patients/{patient_id}/program` используется только для чтения
сохранённых настроек программы.
