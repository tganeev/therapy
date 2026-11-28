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
    "program_status": "В процессе",
    "strike": 3,
    "miss": 0,
    "program": {
      "title": "Реабилитация после инсульта",
      "assigned_at": "2026-11-12"
    }
  }
]
```

- `today_completed` — сколько комплексов выполнено сегодня.
- `today_total` — сколько комплексов запланировано на сегодня (1..3).
- `program_completion` — доля выполненных комплексов от всей назначенной
  программы; `null`, если комплексы ещё не назначены.
- `program` — `null`, если программа не назначена.
- `program_status`: `Назначена` → `Установлена` → `В процессе` → `Выполнена`.
  `Выполнена` выставляется на следующий день после последнего дня программы.
- `strike` — число дней подряд с выполненным комплексом (в UI — Streak); `miss` — число
  пропущенных дней (увеличивается на следующий день после пропуска, обнуляется
  при выполнении комплекса).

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

## POST `/doctor/patients/{patient_id}/reset-password`

Генерирует и сохраняет новый пароль пациента. Ответ такой же, как у создания
пациента: `{ "id", "login", "role", "initial_password" }`. Старый пароль
перестаёт работать.

## POST `/patient/change-password`

Самостоятельная смена пароля пациентом. Требует токен пациента:

```json
{ "current_password": "старый", "new_password": "новый" }
```

→ 204; 400 — неверный текущий пароль; 422 — новый пароль короче 6 символов.

## POST `/patient/program/install`

Отметка мобильного приложения, что назначенная программа установлена.
Требует токен пациента. Тело необязательно; если передан `assignment_id`,
проверяется принадлежность назначения текущему пациенту.

```json
{ "assignment_id": "опционально" }
```

→ 200: `{ "assignment_id": "uuid", "installed_at": "ISO datetime" }`;
`404` — активного назначения нет.

## POST `/patient/sessions`

Сохранение времени выполнения комплекса из мобильного приложения. Требует
токен пациента; `patient_id` берётся из JWT, а не из тела. Тело — как у
`POST /sessions`, но без `patient_id`. Важное поле сводки: `slot` (`morning`,
`day`, `evening`) — без него факт нельзя привязать к конкретному комплексу.

→ 201 — создана, → 200 — повтор с тем же `id`, → 409 — `id` уже принадлежит
другому пациенту.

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
- В `exercises` комплекса можно передать любое подмножество `ex1`…`ex7` без
  повторов. Порядок заданий задаётся входом.
- `ex7` — «Замер давления и пульса»: мобильное приложение открывает форму без
  камеры; по умолчанию `sets=1`, `reps=1`, `rest_seconds=0`.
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
- `duration_seconds`: сумма `summary.duration_ms` факт-сессий комплекса,
  целое число секунд; для `PENDING` — `null`. Мобильный клиент шлёт время
  каждого упражнения со слотом комплекса в `summary.slot`.
- `systolic`/`diastolic`/`pulse`: значения из `summary` сессии задания `ex7`;
  для `PENDING` — `null`.
- `reps_plan`: сумма `sets × reps` по упражнениям комплекса; по умолчанию 61
  (6 упражнений по 10 повторов + замер давления и пульса как 1 задание).
- `from`/`to` включительно.

В вебе вместо «Повторений» показывается процент `reps_done / reps_plan`.

## Чат врача и пациента

Сообщения хранятся в таблице `chat_messages` и доступны только врачу и самому
пациенту. Роль отправителя сервер вычисляет из JWT, клиент её не передаёт.
История возвращается в порядке увеличения `created_at`.

### GET `/doctor/chats`

Список чатов со всеми пациентами и последним сообщением:

```json
[
  {
    "patient_id": "uuid",
    "patient_name": "Иванова Анна Сергеевна",
    "login": "kindanna",
    "last_message": {
      "id": "uuid",
      "patient_id": "uuid",
      "sender_id": "uuid",
      "sender_role": "patient",
      "body": "Здравствуйте!",
      "created_at": "2026-11-28T12:00:00"
    }
  }
]
```

`last_message` равен `null`, если переписки ещё нет.

### GET `/doctor/patients/{patient_id}/messages`

История переписки врача с пациентом; массив объектов сообщения.

### POST `/doctor/patients/{patient_id}/messages`

```json
{ "body": "Текст сообщения" }
```

→ 201 и объект сообщения; `404` — пациент не найден; `422` — пустое тело.

### GET `/patient/messages`

История переписки текущего пациента с врачом.

### POST `/patient/messages`

```json
{ "body": "Текст сообщения" }
```

→ 201 и объект сообщения; `patient_id` и `sender_id` берутся из токена.

## Ошибки

```json
{ "detail": "Пациент не найден" }
```

- `401` — нет/просрочен JWT;
- `403` — роль не подходит для эндпоинта;
- `404` — пациент не найден;
- `409` — логин уже занят;
- `422` — невалидное тело.

## CORS

Если фронт и API на одном origin (Nginx `/api`), CORS не нужен.
Если на разных — добавить origin фронта в `CORS_ORIGINS`.

## Что остаётся вне пилота

Старые эндпоинты `GET /doctor/patients` с агрегатами, `workouts`, медкарта
и отзывы в этом контракте не участвуют. Загрузка сессий идёт через
`POST /patient/sessions`.
`GET /doctor/patients/{patient_id}/program` используется только для чтения
сохранённых настроек программы.
