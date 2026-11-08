# Деплой на удалённый сервер

Один стек docker compose поднимает всё: PostgreSQL, FastAPI и веб-кабинет.
Единственный публичный порт — веб-кабинет (`WEB_PORT`, по умолчанию 8080):
его nginx отдаёт SPA и проксирует `/api`, `/health`, `/docs`, `/openapi.json`
на api:8000. Фронтенд собирается с `VITE_API_BASE=same-origin` (относительные
URL), поэтому **один и тот же образ работает на любом домене/порту без
пересборки**, а CORS не нужен вовсе. Порты API (8000) и БД (5432) слушают
только 127.0.0.1.

## Быстрый деплой

На сервере нужны только git и docker compose. Дальше три команды:

```bash
git clone <репозиторий> therapy && cd therapy
cp .env.example .env
$EDITOR .env          # обязательно: JWT_SECRET (см. ниже)
docker compose up --build -d
```

Проверка: `curl http://127.0.0.1:8080/health` → `{"status":"ok","database":"ok"}`.
Кабинет: `http://<сервер>:8080`. Демо-данные (по желанию, идемпотентно):

```bash
docker compose run --rm seed   # врач demo@lfk.local / demo123
```

Обязательный минимум в `.env`:

| Переменная | Зачем |
|---|---|
| `JWT_SECRET` | подпись токенов. Сгенерируйте: `openssl rand -hex 32`. Значение по умолчанию — только для локальной разработки |
| `POSTGRES_PASSWORD` | пароль БД (поменяйте от дефолтного `lfk`) |
| `WEB_PORT` | публичный порт кабинета (по умолчанию 8080) |

Остальное (включая `VITE_API_BASE=same-origin`) для типового деплоя менять
не нужно. Данные БД живут в volume `pgdata` и переживают `down && up`.

## HTTPS за хостовым реверс-прокси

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

## Обновление и откат

```bash
git pull
docker compose up --build -d     # миграции применятся при старте api
```

Откат: `git checkout <тег> && docker compose up --build -d` (миграции вниз
не откатываются — при необходимости `pg_restore` из бэкапа).

## Бэкапы

```bash
# бэкап
docker compose exec -T db pg_dump -U lfk lfk | gzip > backup-$(date +%F).sql.gz
# восстановление в чистую БД
docker compose down && docker volume rm therapy_pgdata && docker compose up -d db
sleep 5 && gunzip -c backup-2026-11-08.sql.gz | docker compose exec -T db psql -U lfk lfk
docker compose up -d
```

## Известные ограничения (by design MVP)

- `POST /api/v1/sessions` открыт без аутентификации (идемпотентный upsert по
  client-generated id) — клиенты шлют агрегаты тренировок. Рейт-лимитов нет.
- Swagger (`/docs`) доступен публично через веб-порт — удобно для демо,
  скрывать смысла мало: схема API не секрет.
- Демо-сброс: `docker compose down -v && docker compose up -d && docker compose run --rm seed`
  ( `-v` стирает volume с БД).
