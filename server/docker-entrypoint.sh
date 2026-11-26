#!/bin/sh
# Запуск API в контейнере: сначала миграции, потом uvicorn.
set -e

echo "Применяю миграции БД..."
alembic upgrade head

echo "Создаю учётные записи admin/user..."
python scripts/seed_demo.py

echo "Запускаю API..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
