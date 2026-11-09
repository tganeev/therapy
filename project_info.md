# Проект «Виртуальный инструктор ЛФК» — карта для правок frontend и backend

**Дата:** 31.10.2026 · **Ветка:** `mft` · **Файлов:** 237 (без `.git`)

Полный пофайловый инвентарь всех 237 файлов — в [docs/project-files.md](docs/project-files.md).
Ниже — сжатая карта проекта и список файлов, которые нужно прочитать, чтобы понимать
и безопасно править веб-кабинет и backend.

## Состав проекта

Четыре контура:

| Контур | Файлов | Что внутри |
|---|---:|---|
| `web/` | 127 | 81 в `src/` (21 экран, 21 компонент, 24 модуля `lib/`, API-слой), 35 в `forms/` (33 PNG-макета), 5 в `public/`, 6 конфигов |
| `server/` | 50 | 28 в `app/`, 7 тестов, 5 Alembic, 2 скрипта, 8 конфигов/Docker |
| `android-app/` | 20 | Kotlin-клиент (CameraX + MediaPipe) |
| Корень + `docs/`, `exercises/`, `fixtures/`, `tools/`, `tests/`, CI | 40 | общие конфиги упражнений, golden-фикстуры, эталонный движок |

## Ядро: 14 файлов, дающих полную картину

| Файл | Что даёт |
|---|---|
| [README.md](README.md) | карта репозитория, 4 контура, команды |
| [web/README.md](web/README.md) | роуты, экраны, demo/live, структура `src/` |
| [server/README.md](server/README.md) | эндпоинты, миграции, тесты |
| [docs/web-api-contract.md](docs/web-api-contract.md) | REST-контракт и коды ошибок |
| [types.ts](web/src/api/types.ts) | домен + интерфейс `CabinetApi` — главный файл фронта |
| [index.ts](web/src/api/index.ts) | переключатель demo/live по `VITE_API_BASE` |
| [live.ts](web/src/api/live.ts) | HTTP-клиент, JWT, 401, 501-заглушки |
| [App.tsx](web/src/App.tsx) | все роуты и роли |
| [AuthContext.tsx](web/src/auth/AuthContext.tsx) | токен/роль/`patient_id`, `useApi()` |
| [main.py](server/app/main.py) | сборка FastAPI, CORS, роутеры |
| [doctor.py](server/app/api/v1/doctor.py) | 5 эндпоинтов кабинета врача |
| [session.py](server/app/schemas/session.py) | формат `session_summary` |
| [session.py](server/app/models/session.py) | хранение сессии в БД (JSONB) |
| [docker-compose.yml](docker-compose.yml) | PostgreSQL + API + env |

## Backend: минимальная карта правок

- [config.py](server/app/core/config.py) — env; [security.py](server/app/core/security.py) — bcrypt + JWT; [deps.py](server/app/api/deps.py) — `require_doctor`.
- [sessions.py](server/app/api/v1/sessions.py) — приём сессии; [auth.py](server/app/api/v1/auth.py) — вход.
- [planning.py](server/app/models/planning.py) — актуальная модель назначений/шаблонов/занятий; [program.py](server/app/models/program.py) — старая модель (пишется только сидом).
- [cabinet.py](server/app/services/cabinet.py) — агрегаты, **зеркало** `web/src/lib/aggregates.ts`; [planning.py](server/app/services/planning.py) — назначение программ.
- [seed_demo.py](server/scripts/seed_demo.py) — демо в БД; [conftest.py](server/tests/conftest.py) + `test_*.py` — контрактные тесты; [alembic/env.py](server/alembic/env.py) — миграции.

## Frontend: минимальная карта правок

- [App.tsx](web/src/App.tsx) — роут; [Sidebar.tsx](web/src/components/Sidebar.tsx) — меню; [AppShell.tsx](web/src/components/AppShell.tsx) + [ui.tsx](web/src/components/ui.tsx) — каркас.
- [demo.ts](web/src/api/demo.ts) — демо-адаптер в памяти; [demo.json](web/src/data/demo.json) — датасет (5 652 строки, **генерируется**).
- [aggregates.ts](web/src/lib/aggregates.ts) — итоги/ROM; [workouts.ts](web/src/lib/workouts.ts) — «занятие = план + факт»; [calendar.ts](web/src/lib/calendar.ts); [medical.ts](web/src/lib/medical.ts); [exercises.ts](web/src/lib/exercises.ts).
- 21 экран в [pages/](web/src/pages/) и 21 компонент в [components/](web/src/components/); вся вёрстка — [styles.css](web/src/styles.css) (2 147 строк).

**Не нужны для понимания:** `web/forms/*.png` (макеты), `android-app/**`, почти все `fixtures/**`,
`tools/reference_engine.py`, исторические [main.py](main.py) и [squat_count.py](squat_count.py).

## Порядок чтения (2–3 часа)

1. [README.md](README.md) → [web/README.md](web/README.md) → [server/README.md](server/README.md)
2. [docs/web-api-contract.md](docs/web-api-contract.md)
3. [types.ts](web/src/api/types.ts) → [App.tsx](web/src/App.tsx) → [index.ts](web/src/api/index.ts) + [live.ts](web/src/api/live.ts)
4. [main.py](server/app/main.py) → [doctor.py](server/app/api/v1/doctor.py) → [schemas/session.py](server/app/schemas/session.py)
5. Пара [cabinet.py](server/app/services/cabinet.py) ↔ [aggregates.ts](web/src/lib/aggregates.ts)
6. [exercises/squat.json](exercises/squat.json) + [docs/algo-spec.md](docs/algo-spec.md) §8
7. Запуск: `docker compose up --build`, затем `cd web && VITE_API_BASE=http://localhost:8000 npm run dev`

## Главные ловушки

1. **Два режима фронта:** без `VITE_API_BASE` — демо, с ней — live; правка должна работать в обоих.
2. **Агрегаты дублируются:** `aggregates.ts` и `services/cabinet.py` считают одно и то же вручную.
3. **Часть API только в демо:** вход пациента, `workouts`, медкарта, отзывы, `saveSession` в live отвечают 501.
4. **Контракт-документ отстаёт:** создание пациента и `GET/PUT .../program` есть в коде, но не описаны в `docs/web-api-contract.md`.
5. **`demo.json` генерируется** через `npm run gen:demo`, руками не правится; изменение моделей требует миграции Alembic.
