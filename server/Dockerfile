# Образ бэкенда. Сборка из корня репозитория (build context = "."), поэтому
# внутри /app повторяется структура, нужная и миграциям/uvicorn, и seed-скрипту:
#   /app/server/{app,alembic,alembic.ini,docker-entrypoint.sh,scripts}
#   /app/{tools,configs,exercises,fixtures}  — источники данных для seed_demo.py
#
# seed_demo.py считает корень репозитория как parent^3 от своего пути, а
# gen_demo_data.py (tools/) — как parent^2; поэтому layout обязан совпадать
# с репозиторием.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Сначала зависимости (слой кэшируется, пока не меняются requirements)
COPY server/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Серверный код
COPY server/app ./server/app
COPY server/alembic ./server/alembic
COPY server/alembic.ini ./server/alembic.ini
COPY server/docker-entrypoint.sh ./server/docker-entrypoint.sh
COPY server/scripts ./server/scripts

# Источники данных для seed_demo.py (build_demo читает configs, exercises, fixtures)
COPY tools ./tools
COPY configs ./configs
COPY exercises ./exercises
COPY fixtures ./fixtures

# Рабочий каталог: здесь alembic.ini, alembic/ и пакет app/ (prepend_sys_path = .)
WORKDIR /app/server
RUN chmod +x docker-entrypoint.sh

EXPOSE 8000

# Внутренний healthcheck (Docker) — на тот же /health, что и Compose
HEALTHCHECK --interval=10s --timeout=3s --start-period=15s --retries=6 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2)"

ENTRYPOINT ["./docker-entrypoint.sh"]
