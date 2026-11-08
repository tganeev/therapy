# Виртуальный инструктор ЛФК

Исследовательский MVP: прототип ассистента домашней реабилитации. Пациент
выполняет упражнения перед камерой Android-смартфона или браузера, система
считает повторения, измеряет углы, фиксирует технику и передаёт врачу
агрегированную статистику. **Исходное видео на сервер не передаётся.**

Проект не является медицинским изделием, не ставит диагнозов и не заменяет
очную консультацию специалиста. Общий план — `virtual-lfk-work-plan.md`.

## Структура (монорепозиторий)

| Путь | Содержимое | Владелец |
|---|---|---|
| `android-app/` | нативное Android (Kotlin, CameraX, MediaPipe Pose) | Тимур |
| `web/` | кабинет врача (React PWA; демо- и live-режимы) | Марат |
| `server/` | backend (FastAPI + PostgreSQL + Alembic) | Максим |
| `docs/algo-spec.md` | алгоритмическая спецификация movement-engine | Семён |
| `docs/web-api-contract.md` | контракт REST API кабинета врача | Максим |
| `configs/`, `exercises/` | JSON-конфигурации упражнений (единый формат) | Семён |
| `fixtures/` | golden-фикстуры landmark-последовательностей | Семён |
| `tools/` | эталонный движок, генераторы фикстур и демо-данных | Семён |
| `tests/` | unittest эталонного движка | Семён |
| `docker-compose.yml`, `.env.example` | серверная часть: БД + API | Максим |
| `squat_count.py`, `main.py` | ранний прототип PoseCounter — историческая база порогов | — |

## Серверная часть (быстрый старт)

```bash
cp .env.example .env
docker compose up --build -d
# Кабинет врача (единственная публичная точка): http://localhost:8080
# API и Swagger через тот же nginx: http://localhost:8080/health, /docs
# Напрямую (только с localhost): http://localhost:8000
# Демо-данные (врач demo@lfk.local / demo123): docker compose run --rm seed
```

Порты 8000 (API) и 5432 (БД) по умолчанию слушают только 127.0.0.1; фронт
собирается с `VITE_API_BASE=same-origin` и ходит в API через nginx веб-
кабинета, поэтому CORS не нужен и образ не зависит от адреса сервера.

Деплой на удалённый сервер (включая HTTPS за хостовым реверс-прокси) —
[`docs/deploy.md`](docs/deploy.md). Подробности по API — `server/README.md`.
Кабинет врача в live-режиме без Docker:

```bash
cd web && npm install
VITE_API_BASE=same-origin npm run dev   # /api проксируется на localhost:8000
```

## Алгоритмический контур (ML)

Семён определяет единую математику движения: спецификация в
`docs/algo-spec.md`, конфигурации упражнений в `exercises/*.json`,
эталонная реализация в `tools/reference_engine.py` (Python, stdlib).
Клиенты (Kotlin — Тимур, TypeScript — Марат) реализуют спецификацию и
грузят те же JSON-конфиги; сверка платформ — по golden-фикстурам.

| Путь | Содержимое |
|---|---|
| `tools/reference_engine.py` | эталонная реализация (Python, stdlib) |
| `tools/gen_fixtures.py` | генератор синтетических фикстур (детерминированный) |
| `tools/gen_demo_data.py` | генератор демо-данных кабинета (`web/src/data/demo.json`) |
| `tools/live_check.py` | живая проверка движка на камере/видео, promotion в real-фикстуру |
| `fixtures/*/` | golden-фикстуры с ожиданиями |

### Команды ML-контура

```bash
# тесты (геометрия, фильтр, FSM, контракт + проверка всех golden-фикстур)
venv/bin/python -m unittest discover -s tests

# сверка движка с golden-фикстурами всех упражнений
venv/bin/python tools/reference_engine.py "fixtures/*/*.json"

# поток событий и summary по конкретной фикстуры
venv/bin/python tools/reference_engine.py --events fixtures/shoulder_abduction/102_partial_3reps.json

# перегенерация фикстур после изменения сценариев
venv/bin/python tools/gen_fixtures.py
venv/bin/python tools/gen_fixtures.py shoulder_abduction

# живая проверка: камера -> MediaPipe -> MovementEngine (запись в recordings/)
venv/bin/python tools/live_check.py record squat

# дамп сессии -> golden-фикстура
venv/bin/python tools/live_check.py promote recordings/squat_20260916_1530.json --reps 5
```

Эталонной реализации нужен только Python 3.9+ (stdlib); `jsonschema` в venv —
для валидации конфига по схеме (тест skips, если не установлен).

## Android-клиент

Сборка и установка — `android-app/README.md` (Kotlin, CameraX, MediaPipe;
нужен Android SDK и JDK 17+).

## Требования к backend
Обеспечить механизм формирования программы реабилитации
