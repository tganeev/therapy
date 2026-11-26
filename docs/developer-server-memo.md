# Памятка разработчиков: подключение к серверу

**Дата:** 09.10.2026 · **Для:** Тимур (Android), Марат (Web-кабинет)
**Сервер:** Fervent Aurora · **Ветка:** `feat/backend`

Это краткая инструкция по использованию живого сервера. Полный контракт API —
в [`docs/web-api-contract.md`](web-api-contract.md), типы фронтенда —
в `web/src/api/types.ts`.

---

## 1. Адреса

| Что | Адрес |
|---|---|
| Базовый URL API | `http://159.194.246.91:8000` |
| Swagger UI (документация) | `http://159.194.246.91:8000/docs` |
| OpenAPI JSON (для генерации клиента) | `http://159.194.246.91:8000/openapi.json` |
| Проверка жизни | `GET /health` → `{"status":"ok","database":"ok"}` |

Проверить, что сервер жив:
```bash
curl http://159.194.246.91:8000/health
```

---

## 2. Эндпоинты

| Метод и путь | Назначение | Авторизация |
|---|---|---|
| `POST /api/v1/auth/login` | Вход, выдача JWT | — |
| `POST /api/v1/sessions` | Загрузка сессии с устройства | открыт (до фазы 3) |
| `GET /api/v1/doctor/patients` | Список пациентов | роль `doctor` |
| `GET /api/v1/doctor/patients/{patient_id}` | Пациент + его сессии | роль `doctor` |
| `GET /api/v1/doctor/sessions/{session_id}` | Детальная сессия | роль `doctor` |

---

## 3. Авторизация (JWT Bearer)

- Заголовок: `Authorization: Bearer <токен>` (обязательно слово `Bearer` + пробел).
- Токен живёт **7 дней** (`JWT_EXPIRES_MINUTES=10080`).
- Роли: `doctor` и `patient`. Эндпоинты `/doctor/*` доступны **только** роли `doctor` (у пациента — **403**).

### Доступы в БД (создаёт `seed_demo.py`)

**Врач:**
```
admin / admin
```

**Пациент:**
```
user / user
```

Остальные пациенты создаются врачом в интерфейсе: логин — осмысленное слово
из двух частей (`kindstep`), пароль задаёт врач или генерируется кнопкой. Старые данные удалены миграцией `3f9b21c8a4d7`, перенос
учёток не выполнялся — после обновления заново выполните `seed_demo.py`.

### Пример входа (curl)
```bash
curl -X POST http://159.194.246.91:8000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"login":"admin","password":"admin"}'
```
Ответ:
```json
{
  "access_token": "<jwt>",
  "token_type": "bearer",
  "role": "doctor",
  "full_name": "Администратор",
  "patient_id": null
}
```

Использование токена:
```bash
curl http://159.194.246.91:8000/api/v1/doctor/patients \
  -H "Authorization: Bearer <токен>"
```

---

## 4. Android (Тимур)

1. **Базовый URL:** `http://159.194.246.91:8000`
2. **Загрузка сессии:** `POST /api/v1/sessions`.
   - Авторизация не нужна (до фазы 3).
   - `id` генерирует клиент (UUID). Повторная отправка с тем же `id` идемпотентна —
     обновляет сессию (защита от потерь при обрыве сети).
   - Коды ответа: **201** создано, **200** обновлено, **404** пациент не найден,
     **422** сводка не прошла валидацию.
   - Поле `patient_id` — id пациента из списка врача (см. ниже).
3. **Незашифрованный HTTP:** Android блокирует cleartext-трафик (API 28+).
   Добавь в `AndroidManifest.xml`:
   ```xml
   <application android:usesCleartextTraffic="true" ...>
   ```
4. Для роли пациента (фаза 3) вход — `POST /api/v1/auth/login` теми же
   демо-учётками пациентов; токен слать в `Authorization: Bearer <токен>`.
5. Схемы тела запроса/ответа — в Swagger (`/docs`) и `docs/web-api-contract.md`
   (разделы «Сессия», «Загрузка сессии»).

### Пример сессии (тело POST /api/v1/sessions)
```json
{
  "id": "9f6f0f6e-0000-0000-0000-000000000001",
  "patient_id": "4083f286-0d30-4b8d-a9ee-d10e021449ef",
  "exercise_id": "squat",
  "started_at": "2026-10-09T10:00:00",
  "device": "android",
  "summary": {
    "exercise_id": "squat",
    "total_reps": 9,
    "correct_reps": 6,
    "correct_ratio": 0.667,
    "rom": { "knee_angle_min": [40.7, 40.7, 55.6] },
    "technique_counts": { "torso": 2 },
    "tracking_lost_count": 0,
    "tracked_ratio": 1.0,
    "duration_ms": 32301,
    "summary_state": "completed"
  },
  "reps": [
    { "rep": 1, "t_start_ms": 0, "t_end_ms": 4000, "correct": true,
      "metrics": { "knee_angle_min": 40.7, "knee_angle_max": 158.9 }, "errors": [] }
  ],
  "technique_events": [
    { "rule": "torso_tilt", "prompt_key": "torso", "severity": "warning", "t_ms": 23000 }
  ]
}
```

---

## 5. Web-кабинет врача (Марат)

1. Фронтенд работает в двух режимах:
   - **демо** (по умолчанию) — данные из `web/src/data/demo.json`;
   - **live** — включается переменной окружения `VITE_API_BASE`.
2. Для live-сборки на этот сервер:
   ```bash
   cd web
   VITE_API_BASE=http://159.194.246.91:8000 npm run build
   ```
3. Live-режим шлёт `Authorization: Bearer <токен>` на каждый запрос.
   - Логин: `POST /api/v1/auth/login` (`admin` / `admin`).
   - При **401** токен протух — клиент разлогинивает врача (см. `web/src/api/live.ts`).
4. Типы контракта: `web/src/api/types.ts`; математика агрегатов —
   `web/src/lib/aggregates.ts`.
5. CORS на сервере открыт (`CORS_ORIGINS=*`) — ограничений по источнику нет.

---

## 6. Полезное

- **Пересоздать аккаунты** (на сервере): `docker compose exec api python scripts/seed_demo.py`
  — идемпотентно, безопасно запускать повторно.
- **Если сервер обновлялся:** `cd /opt/therapy && git pull && docker compose up -d --build`.
  Миграция удалит старые записи; сид нужно выполнить заново.
- **При ошибке «Неверный логин или пароль»** — аккаунты не засеяны; выполни команду
  сида из предыдущего пункта.
- **Изменение модели/схем** — контракт правится в `server/` и фиксируется в
  `docs/web-api-contract.md`; обоим клиентам нужно держать типы в синхроне.

---

## 7. Быстрая проверка «всё живо» (с любой машины)

```bash
# 1. Сервер жив
curl -s http://159.194.246.91:8000/health

# 2. Логин врача
TOKEN=$(curl -s -X POST http://159.194.246.91:8000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"login":"admin","password":"admin"}' \
  | python3 -c "import sys,json;print(json.load(sys.stdin)['access_token'])")

# 3. Список пациентов (роль doctor)
curl -s http://159.194.246.91:8000/api/v1/doctor/patients \
  -H "Authorization: Bearer $TOKEN"
```