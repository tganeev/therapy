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
- Миграции применяются автоматически при старте контейнера (`alembic upgrade head`),
  сразу после них создаются аккаунты `admin` и `user` (`seed_demo.py`)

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

## Аккаунты в БД

```bash
# из server/, БД с применёнными миграциями
./venv/bin/python scripts/seed_demo.py
```

В Docker сид выполняется автоматически в `docker-entrypoint.sh` после миграций;
ручной запуск нужен только при локальной разработке.

Скрипт создаёт аккаунты: врач `admin` / `admin` (роль `doctor`, имя
«Администратор») и пациент `user` / `user` (роль `patient`). Повторный запуск
идемпотентен (upsert по логину). История, программы и сессии не засеваются —
демо-набор живёт только в демо-режиме фронтенда.

Миграция `20261126_3f9b21c8a4d7_drop_demo_data_rename_email_login.py` удаляет
старые данные и переименовывает `users.email` → `users.login`. Перенос старых
аккаунтов не предусмотрен: после обновления выполните сид заново.

## Эндпоинты

| Метод | Путь | Назначение |
|---|---|---|
| `GET` | `/health` | статус API и БД (200 / 503) |
| `POST` | `/api/v1/auth/login` | вход по логину/паролю: 200 с JWT, 401 `Неверный логин или пароль` |
| `POST` | `/api/v1/sessions` | загрузка сессии клиентом: 201 создание, 200 повтор (идемпотентно), 404 пациент не найден |
| `GET` | `/api/v1/doctor/patients` | список пациентов кабинета с агрегатами (агрегаты считаются по `web/src/lib/aggregates.ts`) |
| `GET` | `/api/v1/doctor/patients/suggest-login` | осмысленный логин (`kindstep`) для формы создания пациента |
| `POST` | `/api/v1/doctor/patients` | создать пациента по логину и паролю (пароль необязателен): 201, 409 при занятом логине |
| `GET` | `/api/v1/doctor/patients/{id}` | карточка пациента: программа и сессии по убыванию даты (404) |
| `GET` | `/api/v1/doctor/sessions/{id}` | детальная сессия для кабинета врача (404) |
| `GET` | `/api/v1/patient/overview` | свои данные: пациент, программа, плановые занятия, сессии |

Полный контракт — [`docs/web-api-contract.md`](../docs/web-api-contract.md).

**Авторизация:** эндпоинты `/api/v1/doctor/*` требуют заголовок
`Authorization: Bearer <jwt>` и роль `doctor` — иначе 401 (нет/битый/протухший
токен) или 403 (токен роли `patient`). `/api/v1/patient/*` требует роль
`patient` (403 для врача). `POST /api/v1/sessions` пока открыт: привязка
пациента к токену — следующий шаг.

Доступ после `seed_demo.py`: `admin` / `admin` (врач), `user` / `user`
(пациент). Login пациента возвращает `patient_id` в ответе.

## Тесты

Требуют запущенную PostgreSQL (`docker compose up -d db`):

```bash
./venv/bin/pytest
./venv/bin/ruff check . && ./venv/bin/ruff format --check .
```

Покрытие (26 тестов): `/health` (200/503), сессии (создание, идемпотентность,
404/422), авторизация (`login`, 401 без/с битым/протухшим токеном, 403 для
роли `patient`) и агрегаты кабинета — они сверяются с ожиданиями из
`build_demo()`, то есть live- и демо-режимы дашборда не могут разойтись молча.

## Структура

| Путь | Содержимое |
|---|---|
| `app/main.py` | фабрика приложения, CORS, роутеры |
| `app/core/config.py` | настройки из окружения (pydantic-settings) |
| `app/db/` | engine, сессии, `Base` |
| `app/models/` | ORM: `User`, `Program`, `ProgramExercise`, `Session` |
| `app/schemas/` | Pydantic-схемы API (контракт) |
| `app/services/` | агрегаты кабинета врача (`cabinet.py`) |
| `app/api/v1/` | роутеры: `health`, `auth`, `doctor`, `sessions` |
| `app/core/security.py` | bcrypt-хеши паролей и JWT (HS256) |
| `app/api/deps.py` | зависимости `get_current_user` / `require_doctor` |
| `alembic/` | миграции |
| `scripts/seed_demo.py` | демо-данные в БД (из `tools/gen_demo_data.py`), функция `seed(db)` |
| `tests/` | pytest + TestClient (отдельная БД `lfk_test`) |
| `Dockerfile`, `docker-entrypoint.sh` | образ API; миграции + uvicorn |

## Окружение

Переменные — в корневом `.env.example`. Ключевые: `DATABASE_URL`,
`JWT_SECRET`, `CORS_ORIGINS`, `LOG_LEVEL`.
