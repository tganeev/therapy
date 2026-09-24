#!/bin/sh
# Запуск API в контейнере: сначала миграции, потом uvicorn.
set -e

echo "Применяю миграции БД..."
alembic upgrade head

echo "Запускаю API..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
