# Backend: FastAPI + PostgreSQL

Исследовательский MVP «Виртуальный инструктор ЛФК». Backend принимает
метрики тренировок (повторы, углы, события техники) от Android/веб-клиентов
и служит источником данных кабинета врача. **Исходное видео не передаётся
и не хранится** — только агрегаты.

- Контракт API кабинета врача: [`docs/web-api-contract.md`](../docs/web-api-contract.md)
- Формат `session_summary`: [`docs/algo-spec.md`](../docs/algo-spec.md) §8
- План backend-работ: [`virtual-lfk-work-plan.md`](../virtual-lfk-work-plan.md)

## Быстрый старт (Docker)

```bash
# из корня репозитория
cp .env.example .env          # при необходимости — поменять секреты
docker compose up --build
```

- API: `http://localhost:8000`, Swagger: `http://localhost:8000/docs`
- Health: `http://localhost:8000/health`
- Миграции применяются автоматически при старте контейнера (`alembic upgrade head`)

## Локальная разработка (API вне Docker)

```bash
python3 -m venv venv
./venv/bin/pip install -r requirements-dev.txt

# БД — через Docker:
docker compose up -d db

# Миграции:
./venv/bin/alembic upgrade head

# Запуск:
./venv/bin/uvicorn app.main:app --reload
```

> **Важно:** локальный `DATABASE_URL` должен указывать на тот же PostgreSQL,
> что и `docker-compose` (хост-порт из `POSTGRES_PORT` в `.env`, по умолчанию
> 5432; если порт занят — 5433):
> `DATABASE_URL=postgresql+psycopg://lfk:lfk@localhost:5432/lfk`.

Новая миграция после изменения моделей:

```bash
./venv/bin/alembic revision --autogenerate -m "описание"
./venv/bin/alembic upgrade head
```

## Демо-данные

```bash
# из server/, БД с применёнными миграциями
./venv/bin/python scripts/seed_demo.py
```

Скрипт наполняет БД врачом (`demo@lfk.local` / `demo123`), 5 пациентами с
программами и 29 сессиями. Данные строит `build_demo()` из
`tools/gen_demo_data.py` — тот же детерминированный набор, что видит фронтенд
в демо-режиме (`web/src/data/demo.json`), только с «якорем» на сегодня.
Повторный запуск идемпотентен (upsert по ключам).

## Эндпоинты

| Метод | Путь | Назначение |
|---|---|---|
| `GET` | `/health` | статус API и БД (200 / 503) |
| `POST` | `/api/v1/sessions` | загрузка сессии клиентом: 201 создание, 200 повтор (идемпотентно), 404 пациент не найден |
| `GET` | `/api/v1/doctor/sessions/{id}` | детальная сессия для кабинета врача (404) |

Полный контракт — [`docs/web-api-contract.md`](../docs/web-api-contract.md).
Авторизация (JWT, роли `doctor`/`patient`) — фаза 2, эндпоинты кабинета пока
открыты.

## Тесты

Требуют запущенную PostgreSQL (`docker compose up -d db`):

```bash
./venv/bin/pytest
./venv/bin/ruff check . && ./venv/bin/ruff format --check .
```

## Структура

| Путь | Содержимое |
|---|---|
| `app/main.py` | фабрика приложения, CORS, роутеры |
| `app/core/config.py` | настройки из окружения (pydantic-settings) |
| `app/db/` | engine, сессии, `Base` |
| `app/models/` | ORM: `User`, `Program`, `ProgramExercise`, `Session` |
| `app/schemas/` | Pydantic-схемы API (контракт) |
| `app/api/v1/` | роутеры: `health`, `sessions` (далее — `auth`, `doctor`) |
| `alembic/` | миграции |
| `scripts/seed_demo.py` | демо-данные в БД (из `tools/gen_demo_data.py`) |
| `tests/` | pytest + TestClient (отдельная БД `lfk_test`) |
| `Dockerfile`, `docker-entrypoint.sh` | образ API; миграции + uvicorn |

## Окружение

Переменные — в корневом `.env.example`. Ключевые: `DATABASE_URL`,
`JWT_SECRET`, `CORS_ORIGINS`, `LOG_LEVEL`.
