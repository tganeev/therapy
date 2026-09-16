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
| `fixtures/squat/`, `fixtures/knee_flexion/`, `fixtures/shoulder_abduction/` | golden-фикстуры с ожиданиями |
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
```

Эталонной реализации нужен только Python 3.9+ (stdlib); `jsonschema` в venv —
для валидации конфига по схеме (тест skips, если не установлен).
