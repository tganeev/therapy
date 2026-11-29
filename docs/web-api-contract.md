# Контракт REST API кабинета врача

**Потребитель:** React PWA `web/` (кабинет врача и пациентский контур).
**Владелец реализации:** Максим (FastAPI). Формат сводки сессии повторяет
`session_summary` эталонного движка — `docs/algo-spec.md` §8.

Контракт реализован в `server/` (FastAPI); фронтенд работает по нему в двух
режимах:

- **демо** (по умолчанию) — данные из `web/src/data/demo.json`, генерируются
  `tools/gen_demo_data.py` из golden-фикстур эталонным движком;
- **live** — включается переменной `VITE_API_BASE` (например
  `http://localhost:8000`); клиент шлёт `Authorization: Bearer <token>`.

Типы контракта в коде фронтенда: `web/src/api/types.ts`.

## Авторизация

### `POST /api/v1/auth/login`

```json
{ "login": "admin", "password": "..." }
```

→ 200:

```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "role": "doctor",
  "full_name": "Администратор",
  "patient_id": null
}
```

Для роли `patient` в `patient_id` возвращается id пациента:

```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "role": "patient",
  "full_name": "Иванова Анна Сергеевна",
  "patient_id": "8f2b6c1e-6a4d-4f3b-9c7e-1a2b3c4d5e6f"
}
```

→ 401 `{"detail": "Неверный логин или пароль"}` при неверных данных
(неверный пароль или неизвестный логин — ответ одинаковый). Роли: `doctor`,
`patient`.

Для совместимости с кэшированными старыми сборками SPA сервер временно
принимает и поле `email` как псевдоним `login`. Новые клиенты должны слать
только `login`.

Все эндпоинты кабинета (`/api/v1/doctor/*`) требуют роль `doctor`:

- запрос без заголовка `Authorization: Bearer <jwt>` → **401**;
- битый или протухший токен → **401**;
- токен роли `patient` → **403** `{"detail": "Требуется роль врача"}`.

Ответ 401 на любой запрос с протухшим токеном: клиент разлогинивает
пользователя.

### `GET /api/v1/doctor/settings/only-current-date`

Возвращает глобальную настройку мобильного приложения.

→ 200: `{ "only_current_date": true }`

### `PUT /api/v1/doctor/settings/only-current-date`

Тело: `{ "only_current_date": false }`. Ответ — актуальная настройка.

## Пациентский контур

### `GET /api/v1/patient/overview`

Данные пациента для экрана тренировок. Требует роль `patient`; токен врача →
**403** `{"detail": "Требуется роль пациента"}`, без токена — **401**.

→ 200:

```json
{
  "patient": {
    "id": "uuid",
    "full_name": "Иванова Анна Сергеевна",
    "birth_year": 1992,
    "program": {
      "id": "uuid",
      "title": "Реабилитация колена, недели 1–4",
      "assigned_at": "2026-09-06",
      "period_weeks": 4,
      "exercises": []
    }
  },
  "program": {
    "assignment": {
      "id": "uuid",
      "title": "Реабилитация колена, недели 1–4",
      "period_weeks": 4,
      "starts_on": "2026-09-06",
      "ended_at": null,
      "created_at": "2026-09-06",
      "installed_at": null,
      "settings": null
    },
    "templates": [],
    "planned_sessions": [],
    "history": []
  },
  "sessions": [],
  "only_current_date": true
}
```

- `program` — текущее назначение с плановыми занятиями; `null`, если нового
  назначения нет (legacy-программа остаётся в `patient.program`);
- `sessions` — только сессии этого пациента, по убыванию даты;
- `only_current_date` — мобильный клиент разрешает выполнение только за
  текущую дату; при `false` доступны прошлые и будущие даты;
- клиент собирает занятия (`WorkoutView`) существующей функцией
  `web/src/lib/workouts.ts::buildWorkouts`; для legacy-программы без
  `planned_sessions` используется `planFromProgram`.

`assignment.installed_at` — отметка мобильного приложения о установке программы.
Мобильный клиент вызывает `POST /api/v1/patient/program/install`, после чего
статус программы в кабинете врача меняется с «Назначена» на «Установлена».

### `POST /api/v1/patient/program/install`

Требует токен пациента. Тело: `{ "assignment_id": "uuid (необязательно)" }`.
Ответ: `{ "assignment_id": "uuid", "installed_at": "ISO datetime" }`. Без
`assignment_id` отмечается текущее активное назначение; 404 — назначения нет.

### `POST /api/v1/patient/sessions`

То же тело, что у `POST /api/v1/sessions`, но без `patient_id` — пациент
берётся из JWT. Это основной путь для мобильного приложения. В сводке нужно
передавать `slot` (`morning|day|evening`), чтобы время выполнения попало в
нужный комплекс и в агрегаты кабинета. Повтор с тем же `id` идемпотентен;
409 — `id` уже принадлежит другому пациенту.

Для задания `ex7` («Замер давления и пульса») мобильный клиент шлёт ту же
сессию без камеры, добавляя в `summary` поля `systolic`, `diastolic`, `pulse`.
Сервер возвращает их в истории `GET /doctor/patients/{id}/sessions`, где они
используются графиком давления/пульса.

### `POST /api/v1/patient/change-password`

Требует токен пациента. Тело:
`{ "current_password": "старый", "new_password": "новый" }`.
→ 204; → 400 при неверном текущем пароле; → 422, если новый пароль короче 6
символов. JWT остаётся действующим.

## Загрузка сессии (клиент: Android/веб)

### `POST /api/v1/sessions`

Клиент завершает тренировку и отправляет агрегаты — структуру `SessionDetail`
(сводка, повторы, события техники; см. «Сессия» ниже). **`id` генерирует
клиент (UUID)**: повторная отправка с тем же `id` идемпотентна (обновляет
сессию), это защищает от потерь при обрыве сети.

→ 201 — сессия создана; → 200 — обновлена (повтор). Тело ответа в обоих
случаях — `SessionDetail`. → 404 — `patient_id` не найден; → 422 — сводка не
прошла валидацию.

До фазы 3 (привязка пациента к токену) эндпоинт открыт, авторизация не
требуется; проверяется только существование пациента.

## Список пациентов

### `GET /api/v1/doctor/patients`

→ 200: массив строк дашборда (агрегаты считаются на сервере; во фронтенде ту
же математику считает демо-адаптер — `web/src/lib/aggregates.ts`):

```json
[
  {
    "patient": {
      "id": "uuid",
      "full_name": "Иванова Анна Сергеевна",
      "login": "kindanna",
      "birth_year": 1992,
      "program": {
        "id": "uuid",
        "title": "Реабилитация колена, недели 1–4",
        "assigned_at": "2026-09-06",
        "period_weeks": 4,
        "exercises": [
          { "exercise_id": "knee_flexion", "sessions_per_week": 5, "target_reps": 10 }
        ]
      }
    },
    "last_session": { "...": "Session, см. ниже; null — сессий не было" },
    "totals": {
      "sessions": 12,
      "total_reps": 102,
      "correct_reps": 75,
      "correct_ratio": 0.735,
      "avg_tracked_ratio": 0.995
    },
    "program_completion": 0.8,
    "today_completed": 1,
    "today_total": 3,
    "program_status": "В процессе",
    "strike": 4,
    "miss": 0
  }
]
```

`program_completion` — доля выполнения программы на сегодня: план растёт от
`assigned_at` (`sessions_per_week × прошедшие недели`, не больше полного
периода), факт — сессии упражнения с даты назначения. `null` — программы нет.

Порядок — по дате последней сессии (`started_at`) по убыванию; пациенты без
сессий (`last_session: null`) — в конце. Математика 1:1 с
`web/src/lib/aggregates.ts` (демо-режим фронтенда считает теми же функциями).
`patient.birth_year` может быть `null` — новые пациенты создаются только по
логину и паролю. `today_completed` — сколько комплексов реабилитации после
инсульта выполнено сегодня; `today_total` — сколько запланировано (1..3).
`program_status` — `Назначена | Установлена | В процессе | Выполнена`;
`strike` / `miss` — серия выполненных и пропущенных дней. Для пилотного
кабинета см. `docs/pilot-api.md`.

### `GET /api/v1/doctor/patients/suggest-login`

Только врач. Возвращает свободный **осмысленный** логин из двух слов
(например `kindstep`, `bravemove`) для кнопки «Сгенерировать» в форме создания
пациента:

```json
{ "login": "kindstep" }
```

Маршрут объявлен до `GET /patients/{patient_id}`, иначе динамический сегмент
перехватит запрос.

### `POST /api/v1/doctor/patients`

Создаёт аккаунт пациента с ролью `patient` и хешированным паролем; `full_name`
совпадает с логином. Тело запроса:

```json
{ "login": "kindstep", "password": "patient-pass" }
```

Логин нормализуется (пробелы обрезаются, регистр приводится к нижнему),
должен содержать 6–24 строчные латинские буквы. `password` необязателен:
если его нет, сервер генерирует 12-символьный пароль (как кнопка «Сгенерировать»
в форме). Ответ 201:

```json
{
  "id": "uuid",
  "login": "kindstep",
  "role": "patient",
  "initial_password": "patient-pass"
}
```

`initial_password` — пароль, который нужно один раз передать пациенту.
409 — `{"detail": "Пользователь с таким логином уже существует"}` (логин занят);
422 — логин не соответствует формату.

### `POST /api/v1/doctor/patients/{id}/reset-password`

Генерирует новый пароль пациента и возвращает тот же ответ, что создание
пациента (`id`, `login`, `role`, `initial_password`). Старый пароль перестаёт
действовать; 404 — пациент не найден.

## Пациент

### `GET /api/v1/doctor/patients/{id}`

→ 200:

```json
{ "patient": { "...": "как выше" }, "sessions": [ { "...": "Session" } ] }
```

Сессии — по убыванию `started_at`. 404 — пациент не найден или не «свой».

## Сессия

### `GET /api/v1/doctor/sessions/{id}`

→ 200 — `Session` + события:

```json
{
  "id": "uuid",
  "patient_id": "uuid",
  "exercise_id": "squat",
  "started_at": "2026-09-23T17:00:00",
  "device": "android",
  "summary": {
    "exercise_id": "squat",
    "total_reps": 9,
    "correct_reps": 6,
    "correct_ratio": 0.667,
    "rom": { "knee_angle_min": [40.7, 40.7, 55.6] },
    "technique_counts": { "torso": 2 },
    "tracking_lost_count": 0,
    "tracked_ratio": 1.0,
    "duration_ms": 32000,
    "summary_state": "completed",
    "slot": "morning",
    "systolic": 120,
    "diastolic": 80,
    "pulse": 72
  },
  "reps": [
    {
      "rep": 1,
      "t_start_ms": 2000,
      "t_end_ms": 4200,
      "correct": true,
      "metrics": { "knee_angle_min": 40.7, "knee_angle_max": 158.9 },
      "errors": []
    }
  ],
  "technique_events": [
    { "rule": "torso_tilt", "prompt_key": "torso", "severity": "warning", "t_ms": 23000 }
  ]
}
```

Правила соответствия эталонному движку (`tools/reference_engine.py`):

- `rom[<metric>]` — значение на каждый реп, длина массива = `total_reps`;
  ключи метрик — `<feature>_min` / `<feature>_max` по всем признакам
  упражнения (см. `exercises/<id>.json`, `features`);
- `reps[].errors` — ключи подсказок некорректного репа (из
  `rep_quality.on_incorrect.prompt`), пуст для корректного;
- `technique_events[].prompt_key` — ключи из `prompts` конфига упражнения;
- `tracked_ratio` — доля кадров с достаточной видимостью; `summary_state`:
  `completed | interrupted`;
- `slot` — комплекс реабилитации; `systolic`/`diastolic`/`pulse` — необязательные
  показания задания `ex7` (давление и пульс).

## Ошибки

Формат FastAPI: `{ "detail": "текст" }`. Клиент показывает `detail` как есть.
Видеозаписи и исходные кадры по контракту не передаются и не хранятся.
