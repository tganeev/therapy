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
| `exercises/squat.json` | конфигурация приседа (пороги — черновик, согласуются с Маратом) |
| `exercises/exercise-config.schema.json` | JSON Schema формата конфигов |
| `tools/reference_engine.py` | эталонная реализация (Python, stdlib) |
| `tools/gen_squat_fixtures.py` | генератор синтетических фикстур (детерминированный) |
| `fixtures/squat/` | golden-фикстуры с ожиданиями |
| `tests/` | unittest: геометрия, фильтр, FSM, трекинг, контракт событий |
| `squat_count.py`, `main.py`, `android-app/` | ранний прототип PoseCounter — историческая база порогов |

## Команды

```bash
# тесты (геометрия, фильтр, FSM, контракт + проверка всех golden-фикстур)
venv/bin/python -m unittest discover -s tests

# сверка движка с golden-фикстурами отдельно
venv/bin/python tools/reference_engine.py "fixtures/squat/*.json"

# поток событий и summary по конкретной фикстуре
venv/bin/python tools/reference_engine.py --events fixtures/squat/004_tracking_dropout.json

# перегенерация фикстур после изменения сценариев
venv/bin/python tools/gen_squat_fixtures.py
```

Эталонной реализации нужен только Python 3.9+ (stdlib); `jsonschema` в venv —
для валидации конфига по схеме (тест skips, если не установлен).
