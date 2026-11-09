# Handoff: backend/DevOps — «Виртуальный инструктор ЛФК»

**Дата:** 25.09.2026 · **Автор:** Максим (Backend/DevOps) · **Ветка:** `feat/backend`, запушена
**Коммиты:** `73f60bf` (фаза 0) → `21af343` (фаза 1) → `e5215bd` (фаза 2 —
авторизация и кабинет врача) → `d56fe7f` (fix tools: pyright + чистая
`build_demo()`) → `2f5b000` (web: vitest 5). Хендофф и мелкие правки — между
ними (`924d187`, `ab16c5e`, `7547ac9`, `2c9726b`, `345e19f`).
**Статус:** фазы 0–2 закрыты и проверены на живом стеке; хвосты после фазы 2
(подсветка Pylance, vitest 5, чистота `build_demo()`) закрыты — раздел 6.8.
Следующее — фазы 3–5.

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
| 2 | JWT-авторизация (роли doctor/patient), `login`, `GET /api/v1/doctor/patients`, `GET /api/v1/doctor/patients/{id}` | ✅ `e5215bd` |
| 3 | Программы/назначение пациенту, API пациента для Android | ⏳ |
| 4 | Устойчивость, безопасность, структурированные логи | ⏳ |
| 5 | CI/CD полностью, web в Compose, окружения, staging, релиз | ⏳ |
| — | Хвосты после фазы 2: подсветка Pylance, vitest 5, чистота `build_demo()` | ✅ `d56fe7f`, `345e19f`, `2f5b000` |

CI **ещё не запускался ни разу**: workflow срабатывает на push в `main` и на PR,
а PR `feat/backend → main` пока не открыт. Первый прогон — самый рискованный
момент, но оба локально проверяемых риска сняты (детали и цифры — в разделе 6.8):

- фронт-джоба проверена **ровно как в CI** (`npm ci` → `npm test` →
  `npm run build` в `web/`, vitest 5.0.2, 27 тестов, `tsc --noEmit` + vite build;
  `npm ci` ставит из закоммиченного lockfile — 0 vulnerabilities, lock в синхроне);
- backend-джоба (ruff + pytest на postgres-сервисе) воспроизводится командами
  раздела 7 (26 passed);
- дополнительно `npx pyright@1.1.414` даёт **0 errors** на файлах, где раньше
  были красные импорты `gen_demo_data` / `reference_engine`.

Непроверенным остаётся только сам запуск GitHub Actions (`docker`-джоба).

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
8. Web-контур: Node 22.23.2 / npm 10.9.8; `web/node_modules` (ставится `npm ci`) и
   `web/dist` в git не попадают. Тест-раннер — **vitest 5.0.2** (был 3.2.7,
   обновлён вместе с lockfile в `2f5b000`).
9. **Pylance/pyright**: `tools/` подключается к `sys.path` только в рантайме,
   поэтому анализатору путь объявлен явно — `pyrightconfig.json` в корне
   (воркспейс = корень репозитория) и `[tool.pyright] extraPaths = ["../tools"]`
   в `server/pyproject.toml` (воркспейс = `server/`). Проверка без VS Code:
   `npx --yes pyright@1.1.414 --pythonpath server/venv/bin/python <файл>`
   (грабля 18).

## 4. Git

```
* feat/backend          2f5b000   (HEAD; == origin/feat/backend)
  main                  0e11909   == origin/main           (ML + web + план)
  rosalvak_front_test   7bb4d41
  almedamo              63ffffd
```

Коммиты бэкенда:

- `73f60bf` — `feat(server): фаза 0 — FastAPI-каркас + PostgreSQL + Docker + CI`
- `21af343` — `feat(server): фаза 1 — модели, миграция, API сессий, демо-сид`
- `e5215bd` — `feat(server): фаза 2 — JWT-авторизация и API кабинета врача`
- `d56fe7f` — `fix(tools): merge_runs не роняет pyright; вернуть чистую build_demo()`
- `2f5b000` — `chore(web): vitest 3.2.7 -> 5.0.2 (devDependency, пересобранный lockfile)`
- doc-коммиты (хендофф и мелочи): `924d187`, `ab16c5e`, `7547ac9`, `2c9726b`,
  `345e19f` (последний — конфиг Pylance).

Ветка `feat/backend` создана от `main` (в который влит `rosalvak_front_test` —
кабинет врача и демо-данные). Рабочее дерево чистое, ветка запушена.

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

## 6. Что сделано (фазы 1–2, коммиты `21af343`, `e5215bd`)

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

### 6.5 Проверенный результат фазы 1 (сессия 25.09.2026)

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

### 6.6 Фаза 2 — JWT-авторизация и кабинет врача (`e5215bd`)

| Файл | Смысл |
|---|---|
| `server/app/core/security.py` | `hash_password`/`verify_password` (bcrypt 5.x напрямую, без `passlib`), `create_access_token`/`decode_access_token` (PyJWT, HS256, `settings.jwt_*`), `dummy_verify` — «холостая» проверка для несуществующего e-mail. Пароль обрезается до 72 байт: bcrypt 5.x падает на длинном входе |
| `server/app/api/v1/auth.py` | `POST /api/v1/auth/login`: e-mail без учёта регистра и пробелов; 200 `{access_token, token_type:"bearer", role, full_name}`; 401 `{"detail":"Неверный e-mail или пароль"}` — одинаково для неверного пароля и несуществующего e-mail |
| `server/app/api/deps.py` | `HTTPBearer(auto_error=False)` (иначе отсутствие токена даёт 403, а нужен 401); `get_current_user` — 401 на нет/битый/протухший токен и на неизвестного пользователя; `require_doctor` — 403 `"Требуется роль врача"` |
| `server/app/services/cabinet.py` | агрегаты кабинета: `patient_out`, `session_totals`, `program_completion`, `patient_overview` — порт `web/src/lib/aggregates.ts` |
| `server/app/api/v1/doctor.py` | `GET /doctor/patients` и `GET /doctor/patients/{id}`; доступ — `require_doctor` на роутере |
| `server/app/schemas/{auth,patient}.py` | `LoginRequest`, `TokenResponse`; `PatientOut`, `TrainingProgramOut`, `ProgramExerciseOut`, `PatientTotals`, `PatientOverviewOut`, `PatientDetailOut` |
| `server/scripts/seed_demo.py` | `hash_password` берётся из `app.core.security`; выделена переиспользуемая `seed(db)`, её же использует pytest-фикстура |
| `server/tests/{conftest.py,test_auth.py,test_doctor.py}` | фикстуры `doctor`/`doctor_credentials`/`doctor_headers`/`patient_headers`; `tests/conftest.py` добавляет `tools/` в `sys.path` |

Осознанные решения (не пересматривать без причины):

- **JWT: `sub` = `users.id`, роль берётся из БД, а не из токена.** Смена роли
  сразу меняет права; пользователь, удалённый после выдачи токена, получает 401.
- **Математика дашборда ровно одна**: Python-функции — порт `aggregates.ts`, а
  тесты считают ожидания из `build_demo()`. Live- и демо-режим кабинета не
  могут разойтись молча (это же защита на демо).
- **Порядок `GET /doctor/patients` — по последней сессии (убывание)**, как
  сортирует демо-адаптер `web/src/api/demo.ts`; пациенты без сессий — в конце.
- **Ownership «врач ↔ пациент» в схеме нет**: кабинет MVP одномедицинский,
  `/doctor/patients` отдаёт всех `role='patient'`, `/{id}` — 404 для не-пациента.
  Мульти-врачебность потребует миграции; контракт её пока не требует.
- **`GET /api/v1/doctor/sessions/{id}` защищён** тем же `require_doctor` (долг
  фазы 1 закрыт). `POST /api/v1/sessions` остался открытым — привязка пациента
  к токену в фазе 3.
- `birth_year` в ответе строго `int` (как в `web/src/api/types.ts`), поэтому
  пациент без года рождения дал бы 500. Сид всегда его заполняет; при появлении
  пациентов из UI это надо учесть.

### 6.7 Проверенный результат фазы 2 (сессия 25.09.2026)

```
pytest                   26 passed
ruff                     35 файлов formatted, All checks passed
ML-тесты Семёна          20 tests OK (1 skipped: нет jsonschema)
login                    demo@lfk.local/demo123 -> 200, role=doctor
GET /doctor/patients     5 пациентов, totals/program_completion/last_session == build_demo()
GET /doctor/patients/{id} 200, сессии по убыванию started_at
protected session        с токеном 200, без токена 401
роль patient на /doctor/* 403 "Требуется роль врача"
без/битый токен          401 на /doctor/patients и /doctor/sessions/{id}
openapi paths            + /api/v1/auth/login, /api/v1/doctor/patients,
                           /api/v1/doctor/patients/{patient_id}
demo.json                не изменён (git diff пуст)
```

Скрипт живой сверки — `/tmp/verify_phase2.py` (сессионный, в репозиторий не
попал): логинится demo-врачом и сравнивает агрегаты каждой строки списка с
`build_demo()` по математике `aggregates.ts`. Держите его под рукой, как и
`/tmp/verify_demo.py` (раздел 7.1).

**Не сделано в фазе 2:** ручная проверка кабинета в браузере
(`cd web && npm install && VITE_API_BASE=http://localhost:8000 npm run dev`,
вход `demo@lfk.local`/`demo123`) — контракт проверен по JSON, но глазами
дашборд в live-режиме ещё не сверяли. Это первый шаг фазы 3 или PR-ревью.

### 6.8 Хвосты после фазы 2 (сессия 25.09.2026)

Три правки вне кода фазы 2; все запушены и проверены.

1. **`tools/gen_demo_data.py` — тип и структура (`d56fe7f`).**
   - `merge_runs`: `duration += run.t_last_ms or 0.0`. `t_last_ms` объявлен
     `float | None` (None только у движка без кадров), поэтому IDE подсвечивала
     «Operator "+=" not supported for types "float" and "float | None"».
   - В рабочей копии файл оказался «склеен»: запись `demo.json` и `return 0`
     уехали внутрь `build_demo()`, `def main()` исчез. Это ломало
     `server/scripts/seed_demo.py` и `tests/test_doctor.py`
     (`TypeError: 'int' object is not subscriptable`), а прогон pytest
     перегенерировал артефакт демо с якорем на «сегодня» (2026-09-24 → 2026-09-25).
     Структура восстановлена (чистый `build_demo()` + запись только в `main()`),
     `demo.json` возвращён к закоммиченному состоянию. Зафиксировано граблей 17.
2. **Подсветка Pylance (`345e19f`).** `pyrightconfig.json` в корне +
   `[tool.pyright] extraPaths = ["../tools"]` в `server/pyproject.toml` — красный
   `from gen_demo_data import ...` ушёл (грабля 18). Код и рантайм не менялись.
3. **vitest 3.2.7 → 5.0.2 (`2f5b000`).** Мажорное обновление тест-раннера в `web/`
   вместе с пересобранным lockfile (chai 5.3 → 6.2, magic-string 0.30 → 1.4,
   tinybench 2.9 → 6.2, std-env 3.10 → 4.2; устаревшие `@vitest/*` и `vite-node`
   удалены; `lockfileVersion` остался 3, react/vite/typescript не менялись).

Итоговые прогоны (порядок — как в CI-джобах):

```
pytest -p no:warnings       26 passed
ruff check / format --check All checks passed / 35 files formatted
ML-unittest (Семёна)        20 OK (1 skipped: нет jsonschema)
pyright 1.1.414             0 errors: seed_demo.py, test_doctor.py,
                            tests/test_reference_engine.py
npm ci                      0 vulnerabilities, lock в синхроне с package.json
npm test (vitest 5.0.2)     4 файла, 27 passed
npm run build               tsc --noEmit + vite build — успешно
build_demo(2026-09-24)      == web/src/data/demo.json байт-в-байт, файл не пишется
seed_demo.py + живая сверка ок: 5 пациентов, агрегаты == build_demo()
git status                  чисто (все правки закоммичены)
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

### Фаза 2 — авторизация + кабинет врача (неделя 5 плана) ✅ `e5215bd`

Пункты 1–7 и 9 закрыты — детали и решения в разделе 6.6, проверка в 6.7.
**Осталось из фазы 2:** пункт 8, ручная сверка кабинета в браузере
(`cd web && npm install && VITE_API_BASE=http://localhost:8000 npm run dev`,
вход `demo@lfk.local`/`demo123`; CORS по умолчанию ждёт `http://localhost:5173`).
Прогон `npm ci && npm test && npm run build` уже зелёный (27 тестов vitest,
сборка 2 с), поэтому риск фронт-джобы в CI снят — остаётся только глазами
сравнить дашборд live и демо.

Api-клиент уже написан — `web/src/api/live.ts` + `types.ts`. Сверять ответы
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
  фронт-джоба локально зелёная (см. раздел 2), остаётся docker-джоба.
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
| ~~A~~ | ~~Сразу фаза 2~~ | **сделано** (`e5215bd`) | см. разделы 6.6–6.7 |
| B | PR `feat/backend → main` и зелёный CI | если важно зафиксировать фазы 0–2 в main и увидеть docker-джобу | PR на GitHub → починить CI → мердж → дальше фаза 3 |
| **C** | **Фаза 3** (рекомендую) | блокеров нет | назначение программы врачом + пациентский API для Android (раздел 8) |
| D | Пауза: ревью контракта с Маратом/Тимуром | если поля дашборда или DTO Android ещё не подтверждены | показать `docs/web-api-contract.md` + `web/src/api/types.ts`, подтвердить поля, затем C |

Проверка кабинета в браузере (live-режим Vite) — быстрый шаг, который стоит
сделать до или вместе с PR: он закрывает последний незакрытый пункт фазы 2.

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
12. **`passlib` с bcrypt 5.x ломается** — хешируем напрямую через `bcrypt`
    (`app/core/security.py`). Там же пароль обрезается до 72 байт: bcrypt 5.x
    бросает `ValueError` на длинном входе.
13. **`HTTPBearer` с `auto_error=True` отдаёт 403** при отсутствии заголовка, а
    контракт требует 401 → в `app/api/deps.py` включён `auto_error=False` и свой
    401 с `WWW-Authenticate: Bearer`. Фронт (`web/src/api/live.ts`) по 401
    разлогинивает.
14. **`sub` в токене нельзя скармливать в `db.get(User, …)` как строку**: на
    не-UUID будет 500. Сначала `uuid.UUID(sub)`, при ошибке — 401 (битый токен
    не должен давать 500). То же для `GET /doctor/patients/{id}`: не-UUID → 404.
15. **В демо-наборе есть пациент без сессий** (`p-elena`): агрегаты и
    `last_session` обязаны переживать пустой список (`null`), иначе тест ловит
    `KeyError`/500. Проверено `test_doctor.py`.
16. **PyJWT ругается на длину ключа** (`InsecureKeyLengthWarning`: dev-секрет
    20 байт < 32 для HS256) — это шум dev-заглушки, как Starlette-warning;
    лечится заменой `JWT_SECRET` на demo/staging (фаза 4).
17. **`build_demo()` — чистая функция, `main()` — единственное место записи**
    `web/src/data/demo.json`. Не «склеивать» их: если запись файла и `return 0`
    уезжают внутрь `build_demo()`, падают `server/scripts/seed_demo.py` и
    `tests/test_doctor.py` (`TypeError: 'int' object is not subscriptable`), а
    любой прогон pytest/сида перегенерирует `demo.json` с якорем на «сегодня» —
    даты артефакта демо тихо уезжают (см. п. 8). Проверка после правок
    `tools/`: `build_demo(date(2026,9,24))` возвращает dict, **не** меняет файл
    и совпадает с ним байт-в-байт. Мелочь из той же серии: `merge_runs` считает
    `duration += run.t_last_ms or 0.0`, потому что `t_last_ms: float | None`.
18. **Красные `import gen_demo_data` / `import reference_engine` в VS Code — не
    баг.** ML-модули из `tools/` подключаются по имени, а `tools/` попадает в
    `sys.path` только во время выполнения (`seed_demo.py`, `tests/conftest.py`,
    root `tests/test_reference_engine.py`); статический анализ этого не видит и
    рисует «Import could not be resolved». Пути прописаны для анализатора:
    `pyrightconfig.json` в корне (когда воркспейс — корень репозитория) и
    `[tool.pyright] extraPaths = ["../tools"]` в `server/pyproject.toml` (когда
    воркспейс — `server/`). Проверка без VS Code:
    `npx pyright --pythonpath server/venv/bin/python server/scripts/seed_demo.py`
    → «0 errors».

---

## 11. Карта серверной части (актуальные файлы)

```
docker-compose.yml                 db (postgres:16) + api (FastAPI)
.env.example                       шаблон окружения (копировать в .env)
pyrightconfig.json                 Pylance/pyright: extraPaths=["tools"] (ML-импорты по имени)
.github/workflows/ci.yml           backend / frontend / docker
server/
├── Dockerfile, docker-entrypoint.sh, .dockerignore
├── requirements.txt (pinned), requirements-dev.txt
├── pyproject.toml                 ruff + pytest + pyright (extraPaths для tools/)
├── alembic.ini
├── alembic/{env.py, script.py.mako, versions/2026…_initial_schema_*.py}
├── README.md                      запуск, миграции, сид, эндпоинты, структура
├── app/
│   ├── main.py                    create_app(): CORS + health + auth/doctor/sessions
│   ├── api/deps.py                get_current_user (401) / require_doctor (403)
│   ├── api/v1/{health,auth,doctor,sessions}.py
│   ├── core/config.py             Settings (pydantic-settings)
│   ├── core/security.py           bcrypt-хеши + JWT (HS256)
│   ├── db/{base.py, session.py}   Base, engine/SessionLocal/get_db
│   ├── models/{user, program, session}.py    ORM
│   ├── schemas/{session, auth, patient}.py   Pydantic-схемы контракта
│   └── services/cabinet.py        агрегаты дашборда (порт aggregates.ts)
├── scripts/{__init__.py, seed_demo.py}   демо-данные, переиспользуемая seed(db)
└── tests/{conftest, test_health, test_sessions, test_auth, test_doctor}.py
```

Файлы, которыми backend **не владеет** (менять только по согласованию с автором):
`tools/`, `fixtures/`, `exercises/`, `configs/`, `tests/` (ML), `android-app/`, `web/`.

## 12. Ссылки и критерии готовности

| Документ | Зачем |
|---|---|
| [`virtual-lfk-work-plan.md`](virtual-lfk-work-plan.md) | план на 10 недель, роли, риски (риск «Offline sync создаёт дубли → client UUID + идемпотентный endpoint» уже закрыт) |
| [`docs/web-api-contract.md`](docs/web-api-contract.md) | контракт: `login`, `sessions`, `patients`, `patient`, `doctor/sessions` реализованы; фаза 3 — назначение программы и пациентский API |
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
      `cd web && npm ci && npm test` (27 тестов), при правках импортов —
      `npx pyright@1.1.414 --pythonpath server/venv/bin/python <файл>`,
      при правках сида — раздел 7.1
- [ ] PR `feat/backend → main` ещё не открыт; CI ни разу не прогонялся
- [ ] `JWT_SECRET` менять на demo/staging (dev-заглушка в `.env.example`)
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
11. **Фаза 2 (авторизация и кабинет):** выбран вариант A из раздела 9. Решения:
    JWT `sub` = `users.id` с ролью из БД; `HTTPBearer(auto_error=False)` ради 401
    (а не 403) на отсутствие токена; агрегаты кабинета — порт `aggregates.ts` в
    `app/services/cabinet.py`; порядок списка пациентов — как в демо-адаптере;
    ownership «врач↔пациент» не вводился (одномедицинский MVP);
    `GET /doctor/sessions/{id}` защищён, `POST /sessions` пока открыт (фаза 3).
12. **Проверено (фаза 2):** 26 pytest, ruff чисто, ML-тесты 20 OK, фронт
    (`npm ci/test/build`) — 27 тестов vitest и зелёная сборка; на живом стеке
    `login` → 5 пациентов, агрегаты == `build_demo()`, 401 без токена, 403 для
    роли `patient`; `demo.json` не изменён. Не сделано: ручная сверка кабинета
    в браузере (live Vite) — см. 6.7.
13. **Хвосты после фазы 2 (та же сессия):** правка IDE-подсветки в
    `tools/gen_demo_data.py` вскрыла «склеенную» рабочую копию (запись
    `demo.json` внутри `build_demo()`) — падали сид и `test_doctor.py`, а
    артефакт демо уезжал на «сегодня»; структура восстановлена, чистота
    закреплена граблей 17 и проверкой байт-в-байт. Красные импорты Pylance
    закрыты конфигом (грабля 18). vitest в `web/` обновлён до 5.0.2 вместе с
    lockfile и проверен прогоном, идентичным CI-джобе `frontend`. Итоги и цифры
    — раздел 6.8.



---

## 14. Инцидент деплоя: `docker compose run --rm seed` не резолвит `db`

**Дата:** 09.11.2026 · **Ветка:** `main` (`ecf349642`, деплой-состояние)

**Симптом.** На удалённом VPS после `docker compose up --build -d` команда
`docker compose run --rm seed` падает:

```
psycopg.OperationalError: failed to resolve host 'db': [Errno -2] Name or service not known
```

Ошибка возникает на этапе `alembic upgrade head` внутри одноразового
контейнера `seed`.

**Причина.** Одноразовый контейнер `seed` не попадает в ту же Docker-сеть, что
и `db`, поэтому встроенный DNS контейнера не видит алиас `db`. Локально на
Compose v5.1.3 не воспроизводится (профильный сервис с `depends_on` резолвит
`db` корректно), т.е. проявляется на конкретной версии Compose на сервере или
при изменённом compose-файле. Сам стек (`db`/`api`/`web`) при этом поднят
нормально — `api` ходит в `db` без ошибок.

**Обход (использовать его).** Сид выполнять внутри уже запущенного контейнера
`api`, который гарантированно в одной сети с `db`:

```bash
docker compose exec api sh -c "alembic upgrade head && python scripts/seed_demo.py"
```

Команда идемпотентна; миграции и `scripts/seed_demo.py` уже в образе (WORKDIR
`/app/server`, скрипт сам находит корень `/app`).

**Ужесточение compose (по желанию).** Добавить сервису `seed` явную сеть:

```yaml
  seed:
    ...
    networks:
      - default
```

Если `run` всё равно не резолвит `db` — проверить `docker compose version`
(обновить до актуального v2) и использовать `exec`-способ выше.

