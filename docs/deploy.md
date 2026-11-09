# Деплой на удалённый сервер

Один стек docker compose поднимает всё: PostgreSQL, FastAPI и веб-кабинет.
Единственный публичный порт — веб-кабинет (`WEB_PORT`, по умолчанию 8080):
его nginx отдаёт SPA и проксирует `/api`, `/health`, `/docs`, `/openapi.json`
на api:8000. Фронтенд собирается с `VITE_API_BASE=same-origin` (относительные
URL), поэтому **один и тот же образ работает на любом домене/порту без
пересборки**, а CORS не нужен вовсе. Порты API (8000) и БД (5432) слушают
только 127.0.0.1.

## 1. Установка Docker на сервере

Пакет `docker` из репозитория Ubuntu — это **не** Docker Engine, а старый
системный трей-апплет (ставится вместе с `wmdocker`) — он не нужен.
Официальный скрипт `get.docker.com` на Ubuntu focal падает на пакете
`docker-model-plugin` (он не собран для focal), но сам репозиторий Docker
скрипт успевает добавить в `/etc/apt/sources.list.d/docker.list`.

```bash
# Убрать пакет-обманку
apt-get remove -y docker wmdocker

# Репозиторий Docker уже настроен скриптом get.docker.com.
# Если его нет (чистый сервер) — добавить вручную:
# curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
# echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" > /etc/apt/sources.list.d/docker.list

apt-get update

# Ставим всё нужное вручную, БЕЗ docker-model-plugin
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

Под root `sudo` не нужен. Проверка:

```bash
docker --version && systemctl status docker --no-pager | head -5
```

## 2. Залить код на сервер

Способ 1 (рекомендуемый) — rsync с локальной машины (нужен только SSH-доступ):

```bash
rsync -avz \
  --exclude '.git' \
  --exclude '.env' \
  --exclude 'web/node_modules' \
  --exclude 'web/dist' \
  --exclude 'web/forms' \
  --exclude 'server/venv' \
  --exclude 'server/.pytest_cache' \
  --exclude 'server/.ruff_cache' \
  --exclude '**/__pycache__' \
  --exclude 'android-app/.gradle' \
  --exclude 'android-app/build' \
  --exclude 'recordings' \
  /home/maxkram/therapy/ root@<сервер>:/opt/therapy/
```

Слеш в конце источника обязателен (копируется содержимое, а не сама папка).
`.env` не копируем — на сервере создадим свой (см. ниже).

Способ 2 — git clone прямо на сервере (нужен доступ к репозиторию с сервера):

```bash
git clone git@github.com:haitaks/therapy.git /opt/therapy
```

## 3. Окружение

```bash
cd /opt/therapy
cp .env.example .env
openssl rand -hex 32        # сгенерировать JWT_SECRET
$EDITOR .env
```

Обязательный минимум в `.env`:

| Переменная | Зачем |
|---|---|
| `JWT_SECRET` | подпись токенов. Сгенерируйте: `openssl rand -hex 32`. Значение по умолчанию — только для локальной разработки |
| `POSTGRES_PASSWORD` | пароль БД (поменяйте от дефолтного `lfk`) |
| `WEB_PORT` | публичный порт кабинета (по умолчанию 8080) |

Остальное (включая `VITE_API_BASE=same-origin` и `POSTGRES_PORT=5432`) для
типового деплоя менять не нужно. Данные БД живут в volume `pgdata` и переживают
`down && up`.

## 4. Поднять стек

```bash
docker compose up --build -d
```

Миграции применяются автоматически при старте `api` (`alembic upgrade head`).

## 5. Демо-данные (seed)

Сид выполняется внутри уже запущенного контейнера `api` — он гарантированно
в одной сети с базой (одноразовый `docker compose run --rm seed` на некоторых
версиях Compose не резолвит хост `db`):

```bash
docker compose exec api sh -c "alembic upgrade head && python scripts/seed_demo.py"
```

Команда идемпотентна. Результат: врач `demo@lfk.local` / `demo123`, 5 пациентов,
29 сессий.

## 6. Проверка

```bash
curl http://127.0.0.1:8080/health   # {"status":"ok","database":"ok"}
```

Кабинет: `http://<сервер>:8080`, вход `demo@lfk.local` / `demo123`.

## 7. Фаервол / публичный порт

Публичен только порт кабинета (`WEB_PORT`). На сервере с `ufw`:

```bash
ufw allow 8080/tcp
```

Если фаервола в самой VM нет — открыть порт `8080/tcp` в панели хостинга.
Порты `api` (8000) и `db` (5432) наружу не открывать.

## 8. HTTPS за хостовым реверс-прокси

TLS терминируется на хосте (домен + сертификат — ваши). Прокси достаточно
завернуть на `127.0.0.1:8080`.

### nginx (хостевой)

```nginx
server {
    listen 443 ssl http2;
    server_name therapy.example.ru;

    ssl_certificate     /etc/letsencrypt/live/therapy.example.ru/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/therapy.example.ru/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Caddy (хостевой)

```caddyfile
therapy.example.ru {
    reverse_proxy 127.0.0.1:8080
}
```

Сертификат Caddy получит сам (Let's Encrypt), нужны порты 80/443 и A-запись
домена. Контейнерный nginx пробрасывает `X-Forwarded-*` в API, FastAPI видит
реальную схему/адрес клиента.

## 9. Обновление и откат

```bash
git pull
docker compose up --build -d     # миграции применятся при старте api
```

Откат: `git checkout <тег> && docker compose up --build -d` (миграции вниз
не откатываются — при необходимости `pg_restore` из бэкапа).

## 10. Бэкапы

```bash
# бэкап
docker compose exec -T db pg_dump -U lfk lfk | gzip > backup-$(date +%F).sql.gz
# восстановление в чистую БД
docker compose down && docker volume rm therapy_pgdata && docker compose up -d db
sleep 5 && gunzip -c backup-2026-11-08.sql.gz | docker compose exec -T db psql -U lfk lfk
docker compose up -d
```

## 11. Известные ограничения (by design MVP)

- `POST /api/v1/sessions` открыт без аутентификации (идемпотентный upsert по
  client-generated id) — клиенты шлют агрегаты тренировок. Рейт-лимитов нет.
- Swagger (`/docs`) доступен публично через веб-порт — удобно для демо,
  скрывать смысла мало: схема API не секрет.
- Демо-сброс: `docker compose down -v && docker compose up -d && docker compose exec api sh -c "alembic upgrade head && python scripts/seed_demo.py"`
  ( `-v` стирает volume с БД).
