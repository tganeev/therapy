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
| `app/models/` | ORM-модели (появятся в фазе 1) |
| `app/api/v1/` | роутеры: `health` (далее — `auth`, `doctor`, `patient`) |
| `alembic/` | миграции |
| `tests/` | pytest + TestClient |
| `Dockerfile`, `docker-entrypoint.sh` | образ API; миграции + uvicorn |

## Окружение

Переменные — в корневом `.env.example`. Ключевые: `DATABASE_URL`,
`JWT_SECRET`, `CORS_ORIGINS`, `LOG_LEVEL`.
