# Handoff: backend/DevOps — «Виртуальный инструктор ЛФК»

**Дата:** 25.09.2026 · **Автор:** Максим (Backend/DevOps) · **Ветка:** `feat/backend`, запушена
**Коммиты:** `73f60bf` (фаза 0) → `21af343` (фаза 1) → `924d187` (этот документ)
**Статус:** фазы 0–1 закрыты и проверены на живом стеке. Следующее — фазы 2–5.

Документ писался как передача работы другому агенту/инженеру: здесь состояние
репозитория, принятые решения (их лучше не пересматривать), точные команды
проверки, остаток работ по плану и уже собранные грабли.

---

## 1. Что это за проект и часть

Исследовательский MVP: пациент выполняет ЛФК перед камерой смартфона, Android
локально считает повторы/углы/технику и отправляет на сервер **только агрегаты**
(исходное видео не передаётся и не хранится). Врач видит динамику в веб-кабинете.

Монорепозиторий; план на 10 недель и роли — в
[`virtual-lfk-work-plan.md`](virtual-lfk-work-plan.md).

| Часть | Путь | Владелец |
|---|---|---|
| Android (Kotlin, MediaPipe) | `android-app/` | Тимур |
| Веб-кабинет врача (React PWA) | `web/` | Марат |
| Движок/спецификация/фикстуры (Python) | `docs/algo-spec.md`, `exercises/`, `fixtures/`, `tools/`, `tests/` | Семён |
| **Backend + DevOps** | **`server/`, `docker-compose.yml`, `.github/workflows/ci.yml`, `.env.example`** | **Максим** |

Потребители backend:
- **React-кабинет** (`web/`) — контракт [`docs/web-api-contract.md`](docs/web-api-contract.md), типы `web/src/api/types.ts`. Работает в двух режимах: демо (`web/src/data/demo.json`) и live (`VITE_API_BASE`).
- **Android** — `POST /api/v1/sessions` (контракт описан в том же документе, раздел «Загрузка сессии»).

## 2. TL;DR статус

| Фаза | Что | Статус |
|---|---|---|
| 0 | FastAPI-каркас, `/health`, Alembic, Docker/Compose, CI, README | ✅ `73f60bf` |
| 1 | Модели БД + миграция, `POST /api/v1/sessions`, `GET /api/v1/doctor/sessions/{id}`, демо-сид, тесты | ✅ `21af343` |
| 2 | JWT-авторизация (роли doctor/patient), `login`, `GET /api/v1/doctor/patients`, `GET /api/v1/doctor/patients/{id}` | ⏳ не начата |
| 3 | Программы/назначение пациенту, API пациента для Android | ⏳ |
| 4 | Устойчивость, безопасность, структурированные логи | ⏳ |
| 5 | CI/CD полностью, web в Compose, окружения, staging, релиз | ⏳ |

CI **ещё не запускался ни разу**: workflow срабатывает на push в `main` и на PR,
а PR `feat/backend → main` пока не открыт. Первый прогон — самый рискованный
момент (фронт-джоба `npm test`/`npm run build` локально не проверялась: в этой
копии репозитория нет `web/node_modules`).

## 3. Окружение (специфика этой машины — важно!)

1. **Порт 5432 занят системным PostgreSQL 16** (apt-сервис, слушает 127.0.0.1:5432,
   работает с 23.09; не трогать). Поэтому проектная БД публикуется на **5433**:
   в корневом `.env` стоит `POSTGRES_PORT=5433`. В `.env.example` оставлен
   стандартный 5432 с комментарием про занятый порт.
2. **`.env` в корне создан и в git не попадает** (`.gitignore`: `.env`).
   Шаблон — `.env.example`. Секреты только через env.
3. Python-venv бэкенда — `server/venv` (Python 3.12.3), в git не попадает (`venv/`).
4. Стек уже поднят (`docker compose up --build -d`): `therapy-db-1`
   (`0.0.0.0:5433->5432`, healthy) и `therapy-api-1` (порт 8000, healthy).
5. На машине крутятся **чужие** контейнеры: `otel-collector`, `zipkin`, `grafana`,
   `prometheus` — не останавливать и не переиспользовать.
6. ML-venv (`venv/` в корне) в этой копии **отсутствует**. ML-тесты запускаются
   `python3 -m unittest discover -s tests` (только stdlib; тест на `jsonschema`
   сам себя скипает).
7. Версии в `server/requirements.txt` зафиксированы под Python 3.12
   (fastapi 0.141.1, sqlalchemy 2.0.54, alembic 1.20.0, psycopg 3.3.6,
   pydantic-settings 2.15.0, PyJWT 2.15.0, bcrypt 5.0.0, pytest 9.1.1, ruff 0.16.8).
   `passlib` **не используется** — при работе с bcrypt 5.x он ломается; хешируем
   напрямую через `bcrypt` (см. `server/scripts/seed_demo.py`).

## 4. Git

```
* feat/backend          21af343   == origin/feat/backend   (HEAD)
  main                  0e11909   == origin/main           (ML + web + план)
  rosalvak_front_test   7bb4d41
  almedamo              63ffffd
```

Коммиты бэкенда:

- `73f60bf` — `feat(server): фаза 0 — FastAPI-каркас + PostgreSQL + Docker + CI`
- `21af343` — `feat(server): фаза 1 — модели, миграция, API сессий, демо-сид`

Ветка `feat/backend` создана от `main` (в который влит `rosalvak_front_test` —
кабинет врача и демо-данные). Рабочее дерево чистое.

---

## 5. Что сделано (фаза 0, `73f60bf`)

| Файл | Смысл |
|---|---|
| `server/app/main.py` | фабрика `create_app()`, CORS из настроек, роутеры: `health` (без префикса) и `sessions` с `prefix="/api/v1"` |
| `server/app/core/config.py` | `Settings` (pydantic-settings, `.env`): `database_url`, `jwt_secret`, `jwt_algorithm`, `jwt_expires_minutes`, `cors_origins` + `cors_origin_list`, `log_level`; `get_settings()` кэширован |
| `server/app/db/session.py` | `engine` (`pool_pre_ping=True`), `SessionLocal` (**`autoflush=False`**, `expire_on_commit=False`), зависимость `get_db()` |
| `server/app/db/base.py` | `Base(DeclarativeBase)` |
| `server/app/api/v1/health.py` | `GET /health`: `SELECT 1` → `200 {"status":"ok","database":"ok"}` / иначе `503 {"status":"degraded","database":"error"}` |
| `server/alembic/` | `env.py` берёт URL из `DATABASE_URL`, metadata из `app.models`; имена файлов `20260925_68958e124a58_initial_schema_...py` |
| `server/Dockerfile` + `docker-entrypoint.sh` | slim-образ; entrypoint: `alembic upgrade head` → `uvicorn`; внутри контейнера `HEALTHCHECK` на `/health` |
| `docker-compose.yml` (корень) | `db` (postgres:16, `pg_isready`-healthcheck, volume `pgdata`) + `api` (`depends_on: service_healthy`) |
| `.env.example` | `POSTGRES_*`, `API_PORT`, `LOG_LEVEL`, `JWT_*`, `CORS_ORIGINS` |
| `.github/workflows/ci.yml` | 3 джобы: `backend` (ruff + pytest с postgres-сервисом), `frontend` (`npm ci/test/build` в `web/`), `docker` (build образа API) |
| `README.md` (корень) | переписан под монорепозиторий (был «репозиторий Семёна») |
| `server/README.md` | гайд: запуск, миграции, сид, эндпоинты, структура |

## 6. Что сделано (фаза 1, `21af343`)

### 6.1 Схема БД (миграция `20260925_68958e124a58`)

```
users              id uuid PK (python default uuid4), email varchar(255) UNIQUE,
                   password_hash, full_name, role ('doctor'|'patient'),
                   birth_year int NULL, created_at timestamp,
                   program_id varchar(64) NULL -> programs.id,
                   program_assigned_at date NULL
programs           id varchar(64) PK, title, period_weeks int, created_at
program_exercises  PK (program_id -> programs.id, exercise_id), sessions_per_week, target_reps
sessions           id varchar(36) PK   <-- UUID, сгенерированный КЛИЕНТОМ
                   patient_id uuid -> users.id, exercise_id varchar(64),
                   started_at timestamp (naive), device varchar(16),
                   summary jsonb, reps jsonb, technique_events jsonb
                   индексы: ix_sessions_patient_started(patient_id, started_at),
                            ix_sessions_exercise_id
```

Осознанные отклонения от формулировки плана (неделя 2 перечисляла `patients`,
`exercise_templates`, `training_programs`, `rep_events`, `technique_events`, `users`):

- **`patients` — не отдельная таблица**: пациент = `users` с `role='patient'`
  (в контракте прямо сказано про роли `doctor`/`patient`; Android-контур
  аутентифицирует пациента тем же `login`).
- **`programs` + `program_exercises` вместо training_programs/exercise_templates**:
  назначение — одно поле на `users`; мульти-программность не нужна ни контракту,
  ни кабинету.
- **`reps`/`technique_events` — JSONB, а не таблицы**: контракт отдаёт их единым
  объектом сессии, а агрегация дашборда опирается только на поля `summary`.
  Нормализация дала бы JOIN'ы ради ничего. `summary` тоже JSONB — это буквально
  `session_summary` движка (`docs/algo-spec.md` §8).
- **`started_at` — naive timestamp**: в контракте пример `"2026-09-23T17:00:00"`
  без таймзоны, в `demo.json` так же. Не менять на `timestamptz` без согласования
  с фронтом (появятся `+00:00` в ISO-строках).

### 6.2 API

| Метод | Путь | Ответ |
|---|---|---|
| `GET` | `/health` | 200 `{"status":"ok","database":"ok"}` / 503 |
| `POST` | `/api/v1/sessions` | **201** создано, **200** повтор с тем же `id` (идемпотентно), **404** `patient_id` не найден, **422** сводка не прошла Pydantic |
| `GET` | `/api/v1/doctor/sessions/{id}` | **200** `SessionDetail`, **404** `{"detail":"Сессия не найдена"}` |

`POST` принимает: `id` (UUID клиента), `patient_id`, `exercise_id`, `started_at`,
`device` (`android`|`web`), `summary`, `reps[]`, `technique_events[]`. Ответ — тоже
`SessionDetail` (эхо: удобно Android'у при ретраях). Реализация —
`server/app/api/v1/sessions.py`: `db.get` по PK → создание/обновление. Для повтора
возвращается `JSONResponse(status_code=200, ...)`, т.к. декоратор фиксирует 201.

Схемы — `server/app/schemas/session.py`: `RepEvent`, `TechniqueEvent`,
`SessionSummary`, `SessionCreate`, `SessionOut`, `SessionDetailOut`;
`Literal` для `severity`, `device`, `summary_state`.

**Авторизации в фазе 1 нет** — эндпоинты открыты; это явно записано в
`docs/web-api-contract.md` и `server/README.md`. `docs/web-api-contract.md` —
боевой документ команды: меняем API → правим контракт, а не только код.

### 6.3 Демо-данные: один источник правды

- В `tools/gen_demo_data.py` (файл Семёна) выделена **чистая функция
  `build_demo(anchor=None) -> dict`**; запись файла — в отдельной `main()`. RNG
  локализован внутри (`random.Random(42)`), модульный `RNG` убран. Поведение
  сохранено **байт-в-байт**: `build_demo(date(2026,9,24))` совпадает с
  закоммиченным `web/src/data/demo.json` (проверено `diff`).
- `server/scripts/seed_demo.py` импортирует `build_demo`/`DOCTOR` оттуда же
  (пути добавляются в `sys.path`) и делает **upsert**: врач `demo@lfk.local` /
  `demo123` (bcrypt), 5 пациентов (`anna@`, `dmitry@`, `elena@`, `igor@`,
  `maria@` + `@demo.local`, пароль тот же), 5 программ, 6 program_exercises,
  29 сессий.
- ID сессий — те же `uuid5`, что в demo.json:
  `uuid5(NS, "<patient>/<exercise>/<days_ago>")`, поэтому **не зависят от даты**.
  UUID пациентов генерирует БД.
- Следствие: live-режим кабинета и демо-режим фронта показывают одну и ту же
  историю — и это же «резервный сценарий» на защите (нет сети → демо).
- Поменялись фикстуры/сценарии — `build_demo` подтянет изменения в оба контура.
  Второй, отдельный сид-датасет заводить не нужно.

### 6.4 Тесты и линт

`server/tests/`:

- `conftest.py` — `test_database_url` (session-scope) **создаёт БД `lfk_test`**
  через служебную БД `postgres` (движок с `isolation_level=AUTOCOMMIT`, иначе
  `CREATE DATABASE` нельзя: он запрещён внутри транзакции). Если `DATABASE_URL`
  уже указывает на `lfk_test` (случай CI) — создание пропускается. Фикстура `db`
  делает `create_all`/`drop_all` на каждый тест, `client` подменяет `get_db`
  через `app.dependency_overrides`.
- `test_health.py` — 200 и 503 (503 эмулируется подменой `db_session.engine` на
  движок с заведомо закрытым портом).
- `test_sessions.py` — создание, **идемпотентность** (201 → 200, одна строка,
  обновление полей), 404 по чужому пациенту, 422 по сводке без `duration_ms`,
  детальная выдача, 404 по сессии.

Итого **8 тестов**. Линт: `ruff check` + `ruff format --check` (line-length 100,
select E/W/F/I/B/UP/SIM + `extend-immutable-calls = ["fastapi.Depends", ...]`,
иначе B008 ругается на штатный паттерн FastAPI).

### 6.5 Проверенный результат (сессия 25.09.2026)

```
pytest                   8 passed
ruff                     24 файла formatted, All checks passed
ML-тесты Семёна          20 tests OK (1 skipped: нет jsonschema)
demo.json                не изменён (git diff пуст)
Сверка через API         29 сессий из БД побайтово == build_demo()
POST /api/v1/sessions    201 (создание) -> 200 (повтор) на живом стеке
OpenAPI paths            /health, /api/v1/sessions, /api/v1/doctor/sessions/{session_id}
БД                       users=6, programs=5, program_exercises=6, sessions=29
health                   {"status":"ok","database":"ok"}
```

---

## 7. Как всё поднять и проверить (точные команды)

### Стек целиком (Docker)

```bash
cd /home/maxkram/therapy
cp .env.example .env                  # один раз; на этой машине POSTGRES_PORT=5433
docker compose up --build -d
docker compose ps                     # therapy-db-1 и therapy-api-1 → (healthy)
curl -s localhost:8000/health         # {"status":"ok","database":"ok"}
# Swagger: http://localhost:8000/docs
```

### API локально (без Docker), БД из Compose

```bash
cd server
export DATABASE_URL=postgresql+psycopg://lfk:lfk@localhost:5433/lfk
./venv/bin/alembic upgrade head          # миграции
./venv/bin/python scripts/seed_demo.py   # демо-данные
./venv/bin/uvicorn app.main:app --reload
```

venv уже создан (`server/venv`, Python 3.12.3). Если его нет:

```bash
cd server && python3 -m venv venv && ./venv/bin/pip install -r requirements-dev.txt
```

### Тесты и линт

```bash
cd server
export DATABASE_URL=postgresql+psycopg://lfk:lfk@localhost:5433/lfk
./venv/bin/pytest                                   # 8 passed
./venv/bin/ruff check . && ./venv/bin/ruff format --check .

cd .. && python3 -m unittest discover -s tests      # ML-контур Семёна: 20 OK
```

### Новая миграция (после правки моделей)

```bash
cd server
export DATABASE_URL=postgresql+psycopg://lfk:lfk@localhost:5433/lfk
./venv/bin/alembic revision --autogenerate -m "описание"
git diff alembic/versions/          # глазами проверить diff: не должно быть лишних drop/create
./venv/bin/alembic upgrade head
```

### SQL-проверки

```bash
docker exec therapy-db-1 psql -U lfk -d lfk -c '\dt'
docker exec therapy-db-1 psql -U lfk -d lfk -c 'select role, email, program_id from users order by role, email'
docker exec therapy-db-1 psql -U lfk -d lfk -c 'select count(*) from sessions'
```

### E2E-сверка «БД == build_demo()»

Скрипт сессии был временным (`/tmp/verify_demo.py`, в репозиторий не попал) —
текст в разделе 7.1. Он тянет все 29 сессий через HTTP и сравнивает
`summary`/`reps`/`technique_events` с `build_demo()`. Держите его под рукой при
любых изменениях сида и перед demo.

---

### 7.1 Скрипт сверки демо-данных (сохранить как `/tmp/verify_demo.py`)

```python
"""Сверка: сессии в БД == build_demo() (формат demo.json)."""
import json, sys, urllib.request, uuid

sys.path.insert(0, "/home/maxkram/therapy/tools")
from gen_demo_data import build_demo  # noqa: E402

API = "http://localhost:8000/api/v1"
demo = build_demo()

checked = 0
for expected in demo["sessions"]:
    with urllib.request.urlopen(f"{API}/doctor/sessions/{expected['id']}") as r:
        got = json.load(r)
    assert got["id"] == expected["id"]
    assert got["summary"] == expected["summary"], expected["id"]
    assert got["reps"] == expected["reps"], expected["id"]
    assert got["technique_events"] == expected["technique_events"], expected["id"]
    checked += 1
print(f"OK: {checked} сессий из БД совпали с build_demo()")

with urllib.request.urlopen("http://localhost:8000/openapi.json") as r:
    print("OpenAPI paths:", sorted(json.load(r)["paths"]))

# Идемпотентность POST на живом стеке
with urllib.request.urlopen(f"{API}/doctor/sessions/{demo['sessions'][0]['id']}") as r:
    patient_id = json.load(r)["patient_id"]
payload = {
    "id": str(uuid.uuid4()), "patient_id": patient_id, "exercise_id": "squat",
    "started_at": "2026-09-25T10:00:00", "device": "android",
    "summary": {"exercise_id": "squat", "total_reps": 1, "correct_reps": 1,
                "correct_ratio": 1.0, "rom": {"knee_angle_min": [42.0]},
                "technique_counts": {}, "tracking_lost_count": 0,
                "tracked_ratio": 1.0, "duration_ms": 3000,
                "summary_state": "completed"},
    "reps": [{"rep": 1, "t_start_ms": 0, "t_end_ms": 3000, "correct": True,
              "metrics": {"knee_angle_min": 42.0, "knee_angle_max": 160.0},
              "errors": []}],
    "technique_events": [],
}
req = urllib.request.Request(f"{API}/sessions", data=json.dumps(payload).encode(),
                             headers={"Content-Type": "application/json"}, method="POST")
with urllib.request.urlopen(req) as r:
    first = r.status
with urllib.request.urlopen(req) as r:
    second = r.status
print(f"POST /api/v1/sessions: {first} -> {second}")
print("не забудь удалить тестовую сессию:",
      "docker exec therapy-db-1 psql -U lfk -d lfk -c "
      f"\"delete from sessions where id = '{payload['id']}'\"")
```

---

## 8. Что осталось (по плану работ)

### Фаза 2 — авторизация + кабинет врача (неделя 5 плана)

1. `app/core/security.py`: bcrypt (`hash_password`/`verify_password`) и JWT
   (PyJWT, HS256, `settings.jwt_secret`/`jwt_algorithm`/`jwt_expires_minutes`).
   Настройки под это уже есть — новых полей не требуется.
2. `POST /api/v1/auth/login`: `{email, password}` → `200 {access_token,
   token_type: "bearer", role, full_name}`; `401` при неверных данных.
   Для несуществующего email всё равно выполнять фиктивную проверку bcrypt
   (не светить существование аккаунта по времени ответа).
3. Зависимости: `get_current_user` (`Authorization: Bearer …`, 401 на битый/
   протухший токен — фронт по 401 разлогинивает) и `require_doctor` (403).
4. `GET /api/v1/doctor/patients` → `PatientOverview[]`. Математика —
   **1:1 как в `web/src/lib/aggregates.ts`** (демо-адаптер считает тем же кодом,
   расхождение сразу видно на защите):
   - `totals`: `sessions` = N; `total_reps`/`correct_reps` — суммы по `summary`;
     `correct_ratio` = correct/total (`null` при 0); `avg_tracked_ratio` —
     среднее по не-`null` `tracked_ratio` (`null`, если пусто);
   - `program_completion`: `elapsedDays = max(0, daysBetween(assigned_at, today))`;
     `elapsedWeeks = min(ceil(elapsedDays/7), period_weeks)`;
     `done` = сессии упражнений программы с датой ≥ `assigned_at`;
     `planned = Σ sessions_per_week × elapsedWeeks`;
     `ratio = min(1, done/planned)` (`null`, если `planned = 0`; `null`, если
     программы нет);
   - `last_session` — самая поздняя сессия пациента (`started_at` desc), `null`
     если сессий нет.
5. `GET /api/v1/doctor/patients/{id}` → `{patient, sessions[]}` (по убыванию
   `started_at`); 404 для несуществующего/чужого.
6. **Защитить doctor-эндпоинты, включая уже существующий
   `GET /api/v1/doctor/sessions/{id}`** (сейчас он открыт — это осознанный долг
   фазы 1).
7. Тесты: login ok/401, запрос без токена → 401, patient-токен на doctor-эндпоинт
   → 403, агрегаты на сидированных данных (ожидания можно считать прямо из
   `build_demo()`, чтобы поймать расхождение с демо-контуром).
8. Проверка live-режима: `cd web && npm install && VITE_API_BASE=http://localhost:8000
   npm run dev` → вход `demo@lfk.local`/`demo123`, сверить дашборд с демо-режимом.
   CORS уже настроен (`CORS_ORIGINS`, по умолчанию `http://localhost:5173` — порт Vite).
9. Обновить `docs/web-api-contract.md` (снять оговорку про «до реализации
   авторизации») и `server/README.md` (таблица эндпоинтов).

**Готовый клиент уже написан** — `web/src/api/live.ts` + `types.ts`. Сверять ответы
с ним, а не изобретать поля.

### Фаза 3 — программы и пациентский контур (недели 3–4 плана)

- Назначение программы врачом: `POST /api/v1/doctor/patients/{id}/program`
  (тело — `program_id`/`assigned_at` либо инлайн-программа). **Контрактом пока
  не описан** — дописать в `docs/web-api-contract.md` и согласовать с Маратом
  (кабинет) и Тимуром (Android).
- API пациента для Android: `GET /api/v1/patient/program` (назначенная программа,
  `target_reps`) и `GET /api/v1/patient/sessions` (история, `limit`).
- `POST /api/v1/sessions`: сейчас `patient_id` приходит в теле. На фазе 3 —
  привязывать пациента к токену (`require_patient`), чтобы нельзя было записать
  сессию за другого; решить вопрос обратной совместимости (скорее всего — жёстко).
- Retrofit-клиента Тимура в репозитории **ещё нет**: сначала зафиксировать DTO
  в контракте (snake_case), передать Тимуру, потом менять.

### Фаза 4 — устойчивость и безопасность (недели 6–7 плана)

- Структурированные JSON-логи: request id, метод, путь, статус, длительность —
  без PII и категорически без landmarks/кадров. Отдельно аудировать
  `docker compose logs` на отсутствие видео-данных.
- Явные обработчики ошибок: `IntegrityError` → 409/422 вместо 500; единый
  формат `{"detail": "..."}` (его показывает фронт как есть).
- Проверить CORS (только перечисленные источники) и серверную проверку ролей
  на всех doctor-эндпоинтах.
- Секреты только через `.env`; на demo/staging заменить `JWT_SECRET` (в
  `.env.example` стоит dev-заглушка).
- Compose: healthcheck/`restart: unless-stopped` уже есть; проверить recovery
  (`docker compose down && up` без потери данных — volume `pgdata`).
- Rate limiting, капчи, аудита действий в плане нет — не изобретать.

### Фаза 5 — CI/CD, окружения, релиз (недели 8–10 плана)

- **Первый прогон CI**: открыть PR `feat/backend → main`. Ожидаемые риски:
  фронт-джоба (`npm ci/test/build` в `web/`, локально не проверялась) и
  docker-джоба.
- Добавить **сервис `web`** в `docker-compose.yml` (план недели 1 требует
  web/API/БД одним compose): Dockerfile для `web/` (multi-stage vite build →
  nginx), прокси `/api` на сервис `api` (тогда CORS в проде не нужен).
- Android-джоба в CI (Gradle test/lint/assembleDebug) — только вместе с Тимуром,
  кода Android в репозитории пока нет.
- Публикация образов (GHCR) по тегу, healthcheck-гейт; tagged release
  (`v0.1.0-mvp`).
- Demo/staging: `.env.example` с демо-значениями, инструкция развёртывания на VM,
  `pg_dump` для бэкапа, быстрый сброс демо (`down -v && up` + `seed_demo.py`).
- Проверка «чистой машины»: `git clone && cp .env.example .env && docker compose
  up --build` → `/health` зелёный. Это критерий недели 8 из плана.

---

## 9. Варианты продолжения

| # | Вариант | Когда выбирать | Что делать |
|---|---|---|---|
| **A** | **Сразу фаза 2** (рекомендую) | если блокеров нет | JWT + login + API кабинета + защита doctor-эндпоинтов + тесты (раздел 8) |
| B | Сначала PR `feat/backend → main` и зелёный CI, потом фаза 2 | если важно зафиксировать фазы 0–1 в main и поймать проблемы фронт-джобы/докера раньше | PR на GitHub → починить CI → мердж → вернуться к A |
| C | Пауза: ревью фаз 0–1 и сверка контракта с Маратом | если поля дашборда/контракт ещё не подтверждены фронтом | показать `docs/web-api-contract.md` + `web/src/api/types.ts`, подтвердить поля, затем A |

Какой бы вариант ни выбрал следующий агент — **фазу 2 стоит закрыть до
демо-интеграции**: контракт уже описывает доступ только для роли `doctor`, а
фронт в live-режиме ждёт `login` и `Bearer`-токен.

## 10. Грабли, на которые уже наступали (экономят время)

1. **Занятый порт 5432** → `docker compose up -d db` падает с
   `failed to bind host port …: address already in use`. Причина — системный
   PostgreSQL. Решение: `POSTGRES_PORT=5433` в `.env`.
2. **`flush()` до заполнения NOT NULL полей**: в первой версии сида `db.flush()`
   стоял сразу после `db.add(Program(...))`, а `title`/`period_weeks`
   заполнялись позже → `NotNullViolation` на `programs.title`. Правило: сначала
   заполнить обязательные поля, потом `flush()`.
3. **`autoflush=False`** у `SessionLocal` (осознанно): не полагаться на автофлаш,
   явно вызывать `db.flush()` перед использованием `user.id` и т.п.
4. **`CREATE DATABASE` нельзя внутри транзакции** («cannot run inside a transaction
   block») → движок с `execution_options(isolation_level="AUTOCOMMIT")`
   (см. `tests/conftest.py`).
5. **Ruff B008** ругается на `Depends()` в дефолтах — это штатный паттерн FastAPI,
   лечится конфигом `extend-immutable-calls`, а не переписыванием роутов.
6. **Длинные shell-команды иногда манглятся** в этой среде (exit 127,
   `No such file or directory`): разбивайте на короткие команды; многострочные
   сообщения коммита — через файл + `git commit -F`.
7. **Правка существующих файлов требует `old_text`** (точное совпадение), а
   вставки >6000 символов отклоняются — дробить. Корневой `README.md` проще было
   заменить целиком (`rm` + создание).
8. **`web/src/data/demo.json` — артефакт Семёна**: перегенерация сдвигает все даты
   относительно `anchor_date`. Не коммитить её «заодно» — проверять `git diff`
   (в фазе 1 файл откатан через `git checkout --`).
9. **Системный PostgreSQL и чужие контейнеры** (grafana/prometheus/zipkin/
   otel-collector) — не трогать и не переиспользовать.
10. **Starlette warning** про `httpx` в `TestClient` («install httpx2») — шум,
    тесты проходят; не тратить время.
11. **`tools/gen_demo_data.py` принадлежит Семёну**: правки только поведенчески
    нейтральные, с проверкой `build_demo(anchor)` против `demo.json`.

---

## 11. Карта серверной части (актуальные файлы)

```
docker-compose.yml                 db (postgres:16) + api (FastAPI)
.env.example                       шаблон окружения (копировать в .env)
.github/workflows/ci.yml           backend / frontend / docker
server/
├── Dockerfile, docker-entrypoint.sh, .dockerignore
├── requirements.txt (pinned), requirements-dev.txt
├── pyproject.toml                 ruff (line-length 100) + pytest (pythonpath=".")
├── alembic.ini
├── alembic/{env.py, script.py.mako, versions/2026…_initial_schema_*.py}
├── README.md                      запуск, миграции, сид, эндпоинты, структура
├── app/
│   ├── main.py                    create_app(): CORS + health + /api/v1/sessions
│   ├── core/config.py             Settings (pydantic-settings)
│   ├── db/{base.py, session.py}   Base, engine/SessionLocal/get_db
│   ├── models/{user, program, session}.py    ORM
│   ├── schemas/session.py         Pydantic-схемы контракта
│   └── api/v1/{health.py, sessions.py}
├── scripts/seed_demo.py           демо-данные из tools/gen_demo_data.py
└── tests/{conftest.py, test_health.py, test_sessions.py}
```

Файлы, которыми backend **не владеет** (менять только по согласованию с автором):
`tools/`, `fixtures/`, `exercises/`, `configs/`, `tests/` (ML), `android-app/`, `web/`.

## 12. Ссылки и критерии готовности

| Документ | Зачем |
|---|---|
| [`virtual-lfk-work-plan.md`](virtual-lfk-work-plan.md) | план на 10 недель, роли, риски (риск «Offline sync создаёт дубли → client UUID + идемпотентный endpoint» уже закрыт) |
| [`docs/web-api-contract.md`](docs/web-api-contract.md) | контракт: `POST /sessions` реализован; `login`/`patients`/`patient` — впереди |
| [`docs/algo-spec.md`](docs/algo-spec.md) §8 | формат `session_summary` (храним и отдаём как есть) |
| [`web/src/api/types.ts`](web/src/api/types.ts) | TS-типы контракта (истина для фронта) |
| [`web/src/lib/aggregates.ts`](web/src/lib/aggregates.ts) | математика дашборда, которую повторяет backend |
| [`web/src/api/live.ts`](web/src/api/live.ts) | живой клиент кабинета (какие поля ждёт) |
| [`server/README.md`](server/README.md) | как запускать серверную часть |

**Definition of Done для задач backend** (план, раздел 8): API-контракт не
расходится с реализацией; есть тесты; документация обновлена; функция не ломает
сквозной demo-flow (Android → backend → дашборд врача); исходное видео не
появляется в payload, логах и БД.

**Чек-лист следующего шага:**

- [ ] `.env` не коммитить (секреты), `.env.example` — поддерживать актуальным
- [ ] изменения схемы БД — только новой миграцией (autogenerate + глазами diff)
- [ ] прогоны после правок: `pytest`, `ruff check`/`format --check`, ML-unittest,
      при правках сида — раздел 7.1
- [ ] PR `feat/backend → main` ещё не открыт; CI ни разу не прогонялся
- [ ] `docs/web-api-contract.md` обновлять вместе с кодом (это контракт трёх команд)

---

## Приложение B. Хронология работы (как принимались решения)

1. **Ревью материалов** (без кода): `virtual-lfk-work-plan.md`, `docs/algo-spec.md`,
   `docs/web-api-contract.md`, `web/src/api/types.ts`, `web/src/lib/aggregates.ts`,
   `tools/gen_demo_data.py`, `tools/reference_engine.py`, `fixtures/`, README
   фронта и Android, ранний прототип (`squat_count.py`, `main.py`).
2. **Установлено:** backend в репозитории отсутствует в любой ветке; ML-контур и
   кабинет врача живут в разных ветках; API-контракт написан заранее (и его
   владелец — Максим); демо-данные уже детерминированы и генерируются из golden-фикстур.
3. **Решение о ветках:** консолидировать ML + фронт в `main` (мердж
   `rosalvak_front_test`: кабинет врача, демо-данные, README), серверную часть
   вести в `feat/backend`. Обе ветки запушены.
4. **Фаза 0** (≈ как «неделя 1» плана по Максиму): venv, FastAPI-каркас,
   `/health`, Alembic-заготовка, Dockerfile, Compose (db+api), CI, README монорепы.
   Проверено живым `docker compose up --build` и `curl /health`.
5. **Решение по конфликту портов:** системный PostgreSQL занимает 5432 →
   проектный `db` публикуется на 5433 (через `.env`), это задокументировано в
   README и `.env.example`.
6. **Решение по тестовой БД:** не мокать БД, а работать с настоящей PostgreSQL,
   но в изолированной базе `lfk_test`, которая создаётся на лету и пересоздаётся
   схемой на каждый тест. Тот же приём работает в CI (там `DATABASE_URL` уже
   указывает на `lfk_test`).
7. **Решение по демо-данным:** не писать второй генератор, а выделить в
   `tools/gen_demo_data.py` чистую `build_demo()`, которую импортирует и файл
   `demo.json`, и серверный сид. Рефакторинг проверен сверкой
   `build_demo(2026-09-24)` с закоммиченным `demo.json` (совпадение байт-в-байт).
8. **Фаза 1:** модель данных (см. раздел 6.1), миграция, `POST /api/v1/sessions`
   с идемпотентностью по клиентскому UUID, `GET /api/v1/doctor/sessions/{id}`,
   `scripts/seed_demo.py`, 8 тестов, обновление контракта и README.
9. **Проверено на живом стеке:** 29 сессий из БД побайтово совпали с `build_demo()`
   через HTTP; `POST` даёт 201 → 200 при повторе; линт и тесты зелёные; ML-тесты
   после рефакторинга — 20 OK.
10. **Осознанно отложено:** авторизация и агрегаты кабинета (фаза 2); сервис
    `web` в Compose и Android-джоба в CI (фаза 5); PR и первый прогон CI.


