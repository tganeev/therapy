# Инструкция по выкладке нового фронтенда

Кому: человеку с SSH-доступом к серверу `2.26.73.137`.
Что выкладываем: новый фронтенд из ветки `sft`.
Куда: текущий сайт на `http://2.26.73.137:8080`.

> Важно: это инструкция только для фронтенда. Backend, PostgreSQL и Nginx уже работают.
> API доступен через тот же домен: `/api/*` и `/health` проксируются Nginx.

---

## 0. Что уже сделано

- Новые формы открываются по `/` и `/prototype`.
- Старый кабинет остался на `/legacy` и старых путях `/login`, `/patients` и т.д.
- В прототипе есть режимы «Демо» и «Live API».
- Сборка умеет работать с API по адресу `http://2.26.73.137:8080`.
- Проверено: `tsc`, 165 тестов, `vite build`.

Чего я не могу сделать без SSH:

- заменить файлы на сервере;
- перезагрузить Nginx;
- обновить seed/БД;
- проверить, что именно отдаёт боевой Nginx.

---

## 1. Что попросить у владельца сервера

Нужны:

1. SSH-доступ:
   - хост: `2.26.73.137`;
   - порт (обычно `22`);
   - пользователь;
   - ключ или пароль.
2. Путь, откуда Nginx раздаёт сайт.
3. Информация: Nginx на хосте или в Docker.
4. Разрешение на замену статики и бэкап.

Не пересылайте приватный SSH-ключ в чат. Лучше добавить публичный ключ исполнителя в `~/.ssh/authorized_keys`.

---

## 2. Подключение и разведка

```bash
ssh user@2.26.73.137
# или, если другой порт:
ssh -p 2222 user@2.26.73.137
```

После входа:

```bash
whoami
hostname
```

Найти Nginx и путь сайта:

```bash
sudo nginx -T 2>/dev/null | grep -E "server_name|root|proxy_pass|listen"
```

Пример того, что нужно найти:

```text
server_name 2.26.73.137;
root /var/www/lfk;
location /api/ { proxy_pass http://127.0.0.1:8000; }
```

Если Nginx в Docker:

```bash
docker ps
docker inspect <nginx-container> | grep -A 10 Mounts
```

Запомните `WEB_ROOT` — путь, куда класть `dist`.

Проверка API:

```bash
curl -sS http://127.0.0.1:8080/health
# ожидаем: {"status":"ok","database":"ok"}
```

---

## 3. Бэкап

Обязательно до замены файлов:

```bash
WEB_ROOT=/var/www/lfk   # подставьте свой путь
STAMP=$(date +%F-%H%M)
sudo cp -a "$WEB_ROOT" "${WEB_ROOT}.bak.${STAMP}"
```

Проверьте, что бэкап создан:

```bash
ls -ld "${WEB_ROOT}.bak."*
```

---

## 4. Сборка фронтенда

### Вариант A — собрать на сервере

Нужны Node.js 20+ и npm. Если камера понадобится позже — перед сборкой выполнить `npm run fetch:model`.

```bash
cd /path/to/therapy/web
npm ci
# камера сейчас не нужна — модель MediaPipe можно не качать
VITE_API_BASE=http://2.26.73.137:8080 npm run build
```

Проверьте, что в `dist/index.html` есть ссылки на новые assets, а сборка завершилась без ошибок.

### Вариант B — собрать локально и залить

На машине, где есть исходники:

```bash
cd web
npm ci
# камера сейчас не нужна — модель MediaPipe можно не качать
VITE_API_BASE=http://2.26.73.137:8080 npm run build
```

Затем:

```bash
rsync -av --delete dist/ user@2.26.73.137:/tmp/lfk-dist/
```

На сервере:

```bash
sudo rsync -av --delete /tmp/lfk-dist/ "$WEB_ROOT"/
```

> `--delete` удаляет старые хешированные файлы. Он безопасен только после бэкапа и при правильном `WEB_ROOT`.

---

## 5. Права и Nginx

```bash
sudo chown -R www-data:www-data "$WEB_ROOT"
sudo find "$WEB_ROOT" -type d -exec chmod 755 {} \;
sudo find "$WEB_ROOT" -type f -exec chmod 644 {} \;
```

Если менялся только `dist`, перезагрузка Nginx не обязательна. Если менялся конфиг:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Если Nginx в Docker:

```bash
docker compose restart nginx
# или имя сервиса из docker compose ps
```

---

## 6. Проверка после выкладки

Открыть в приватном окне браузера:

1. `http://2.26.73.137:8080/health` — API и БД.
2. `http://2.26.73.137:8080/` — должны открыться **новые формы**.
3. `/legacy` — старый экран выбора роли.
4. `/legacy/login` — редирект на `/login`.
5. `/login` — старый вход.
6. `/prototype` — новые формы.
7. В шапке `/prototype` — переключатель «Демо / Live API».
8. «Live API» → вход `demo@lfk.local / demo123`.
9. Пациенты, обзор, программа, расписание.

Проверка через curl:

```bash
curl -sS -I http://2.26.73.137:8080/
curl -sS http://2.26.73.137:8080/health
curl -sS -I http://2.26.73.137:8080/prototype
curl -sS -I http://2.26.73.137:8080/legacy
```

Важно: Nginx должен отдавать `index.html` для `/prototype` и `/legacy` (SPA-fallback). Если на этих путях 404 — нужен `try_files`:

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

---

## 7. Если что-то пошло не так

### Открывается старый интерфейс

- проверьте, что заменили именно `WEB_ROOT`;
- проверьте `curl -sS http://127.0.0.1:8080/ | grep assets`;
- откройте приватное окно / очистите кэш;
- проверьте, не кэширует ли `index.html` Nginx.

### `/prototype` отдаёт 404

Нет SPA-fallback. Добавьте `try_files` и перезагрузите Nginx.

### Live API не входит

- `/health` должен быть `200`;
- откройте DevTools → Network → `POST /api/v1/auth/login`;
- проверьте, что сборка сделана с `VITE_API_BASE=http://2.26.73.137:8080`;
- если фронт и API на одном origin, CORS не нужен;
- если API на другом домене — добавьте origin в `CORS_ORIGINS`.

### Откат

```bash
sudo rm -rf "$WEB_ROOT"
sudo mv "${WEB_ROOT}.bak.${STAMP}" "$WEB_ROOT"
sudo systemctl reload nginx
```

---

## 8. Про данные Live API

После выкладки фронта Live API покажет **старые демо-данные**:

- «Реабилитация колена, недели 1–4»;
- 1 упражнение;
- старые сессии.

Это данные текущего backend seed, а не ошибка фронта.

Новый stroke-сценарий с Анной и 12 упражнениями пока доступен только в режиме **«Демо»**.

Чтобы Live тоже стал stroke, нужен отдельный этап:

1. обновить `tools/gen_demo_data.py` / seed;
2. пересобрать API;
3. аккуратно обновить БД (старые `program_exercises` и `sessions` сами не удалятся);
4. проверить пациентов и программы.

Это не входит в выкладку фронта и требует отдельного согласования.

---

## 9. Что останется на следующий этап (C2)

Полная интеграция новых форм с backend:

- 12 упражнений с `metric1/metric2`;
- замеры до/после;
- отзывы;
- сохранение сессии;
- медкарта;
- замена localStorage в прототипе на API.

Для этого нужны миграции, новые таблицы и endpoints. Без этого новые формы работают: чтение — Live, редактирование/замеры/отзывы — локально.

---

## 10. Что прислать после выполнения

Короткий отчёт:

```text
1. WEB_ROOT:
2. Бэкап создан: да/нет, путь:
3. Сборка: версия/дата
4. /health: 200/...
5. /: новые формы да/нет
6. /legacy: работает да/нет
7. /prototype: работает да/нет
8. Live API вход: работает да/нет
9. Ошибки в консоли:
```

Если что-то не работает — пришлите вывод:

```bash
sudo nginx -T | grep -E "server_name|root|proxy_pass"
curl -sS -I http://127.0.0.1:8080/
curl -sS http://127.0.0.1:8080/health
```
