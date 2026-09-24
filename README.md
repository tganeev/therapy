# Виртуальный инструктор ЛФК — алгоритмический контур

Репозиторий Семёна (ML): спецификации, конфигурации упражнений, эталонная
реализация и golden-фикстуры movement-engine. Общий план проекта —
`virtual-lfk-work-plan.md`.

Клиенты (Kotlin — Тимур, TypeScript — Марат) реализуют спецификацию и грузят
те же JSON-конфиги; сверка платформ — по golden-фикстурам.

## Структура

| Путь | Содержимое |
|---|---|
| `docs/algo-spec.md` | алгоритмическая спецификация: pipeline, координаты, фильтр, признаки, FSM, правила, события |
| `configs/pipeline.json` | общие параметры: One Euro, политика подсказок |
| `exercises/squat.json` | присед (пороги — черновик, согласуются с Маратом) |
| `exercises/knee_flexion.json` | сгибание колена, правая нога |
| `exercises/shoulder_abduction.json` | отведение плеча, правая рука |
| `exercises/exercise-config.schema.json` | JSON Schema формата конфигов |
| `tools/reference_engine.py` | эталонная реализация (Python, stdlib) |
| `tools/gen_fixtures.py` | генератор синтетических фикстур всех упражнений (детерминированный) |
| `tools/gen_demo_data.py` | генератор демо-данных кабинета врача из golden-фикстур (`web/src/data/demo.json`) |
| `tools/live_check.py` | живая проверка движка на камере/видео (`record`) и повышение записи сессии в real-фикстуру (`promote`) |
| `fixtures/squat/`, `fixtures/knee_flexion/`, `fixtures/shoulder_abduction/` | golden-фикстуры с ожиданиями |
| `web/` | кабинет врача (React PWA, демо-режим на данных из фикстур; см. `web/README.md` и `docs/web-api-contract.md`) |
| `tests/` | unittest: геометрия, фильтр, FSM, трекинг, контракт событий |
| `squat_count.py`, `main.py`, `android-app/` | ранний прототип PoseCounter — историческая база порогов |

## Команды

```bash
# тесты (геометрия, фильтр, FSM, контракт + проверка всех golden-фикстур)
venv/bin/python -m unittest discover -s tests

# сверка движка с golden-фикстурами всех упражнений (конфиг подбирается сам)
venv/bin/python tools/reference_engine.py "fixtures/*/*.json"

# поток событий и summary по конкретной фикстуре
venv/bin/python tools/reference_engine.py --events fixtures/shoulder_abduction/102_partial_3reps.json

# перегенерация фикстур после изменения сценариев (все / одно упражнение)
venv/bin/python tools/gen_fixtures.py
venv/bin/python tools/gen_fixtures.py shoulder_abduction

# живая проверка: камера -> MediaPipe -> MovementEngine; окно со счётчиком,
# фазой и подсказкой; поток сессии пишется в recordings/ (gitignored)
venv/bin/python tools/live_check.py record squat

# replay видеозаписи через тот же путь (детерминированные таймстемы)
venv/bin/python tools/live_check.py record squat --from-video session.mp4

# дамп сессии -> golden-фикстура в fixtures/squat/9NN_*.json (--reps — сколько
# повторений было на самом деле; --pin фиксирует метрики движка как baseline);
# проверяется сразу и дальше гоняется тестами автоматически
venv/bin/python tools/live_check.py promote recordings/squat_20260916_1530.json --reps 5

# кабинет врача (демо-режим, вход demo@lfk.local / demo123)
cd web && npm install && npm run dev
```

Эталонной реализации нужен только Python 3.9+ (stdlib); `jsonschema` в venv —
для валидации конфига по схеме (тест skips, если не установлен).
