#!/usr/bin/env bash
#
# collect_project.sh — собирает весь Python-код FastAPI-проекта в один файл.
#
# Использование:
#   ./collect_project.sh [путь_к_проекту] [выходной_файл]
#
# Примеры:
#   ./collect_project.sh
#   ./collect_project.sh .
#   ./collect_project.sh ./my_fastapi_app collected.py

set -euo pipefail

# ---------- Аргументы ----------
PROJECT_DIR="${1:-.}"
OUTPUT_FILE="${2:-collected_project.py}"

if [[ ! -d "$PROJECT_DIR" ]]; then
    echo "Ошибка: '$PROJECT_DIR' не является директорией" >&2
    exit 1
fi

PROJECT_DIR="$(cd "$PROJECT_DIR" && pwd)"

# Абсолютный путь к выходному файлу
OUT_DIR="$(dirname "$OUTPUT_FILE")"
OUT_BASE="$(basename "$OUTPUT_FILE")"
if [[ -d "$OUT_DIR" ]]; then
    OUTPUT_FILE="$(cd "$OUT_DIR" && pwd)/$OUT_BASE"
else
    OUTPUT_FILE="$(pwd)/$OUT_BASE"
fi

# ---------- Настройки ----------

# Папки, которые нужно игнорировать при обходе
IGNORE_DIRS=(
    ".git" ".venv" "venv" "env" "__pycache__"
    ".mypy_cache" ".pytest_cache" ".ruff_cache"
    "node_modules" ".idea" ".vscode"
    "dist" "build" "migrations" "alembic"
    "tests" "test" ".tox" ".eggs"
)

# Файлы, которые нужно игнорировать
IGNORE_FILES=(
    "__init__.py"
    "conftest.py"
    "setup.py"
    "collect_project.py"
    "collected_project.py"
    "collect_project.sh"
)

# Порядок модулей (по префиксу имени) — для правильной последовательности
ORDER_PREFIXES=(
    "core" "config" "settings" "env"
    "db" "database" "session"
    "models" "model"
    "schemas" "schema"
    "crud" "repositories" "repository"
    "services" "service"
    "deps" "dependencies"
    "api" "routes" "routers" "endpoints"
    "main" "app" "application"
)

# ---------- Служебные функции ----------

# Проверка, нужно ли игнорировать директорию (по имени)
should_ignore_dir() {
    local name="$1"
    [[ "$name" == .* ]] && return 0
    local d
    for d in "${IGNORE_DIRS[@]}"; do
        [[ "$name" == "$d" ]] && return 0
    done
    return 1
}

# Проверка, нужно ли игнорировать файл (по имени)
should_ignore_file() {
    local name="$1"
    local f
    for f in "${IGNORE_FILES[@]}"; do
        [[ "$name" == "$f" ]] && return 0
    done
    return 1
}

# Префикс модуля по имени файла (для сортировки)
module_prefix() {
    local name="$1"
    local i=0
    local p
    for p in "${ORDER_PREFIXES[@]}"; do
        if [[ "$name" == "$p" || "$name" == "$p"_* ]]; then
            printf "%02d" "$i"
            return
        fi
        i=$((i + 1))
    done
    printf "%02d" "${#ORDER_PREFIXES[@]}"
}

# ---------- Сбор файлов ----------

# Формируем корректное выражение для find:
#   \( -name ".git" -o -name ".venv" -o ... \)
FIND_EXPR=()
first=1
for d in "${IGNORE_DIRS[@]}"; do
    if [[ $first -eq 1 ]]; then
        FIND_EXPR+=( -name "$d" )
        first=0
    else
        FIND_EXPR+=( -o -name "$d" )
    fi
done

# Собираем список .py-файлов
mapfile -t PY_FILES < <(
    find "$PROJECT_DIR" \
        \( "${FIND_EXPR[@]}" \) -prune -o \
        -type f -name "*.py" -print \
    | while IFS= read -r f; do
        base="$(basename "$f")"
        skip=0
        for ig in "${IGNORE_FILES[@]}"; do
            [[ "$base" == "$ig" ]] && { skip=1; break; }
        done
        [[ $skip -eq 1 ]] && continue
        prefix="$(module_prefix "${base%.py}")"
        echo "$prefix|$f"
    done | sort -t'|' -k1,1 -k2,2 | cut -d'|' -f2-
)

if [[ ${#PY_FILES[@]} -eq 0 ]]; then
    echo "Не найдено Python-файлов для сборки в '$PROJECT_DIR'" >&2
    exit 1
fi

echo "Найдено файлов: ${#PY_FILES[@]}"
for f in "${PY_FILES[@]}"; do
    echo "  - ${f#"$PROJECT_DIR"/}"
done

# ---------- Сборка выходного файла ----------

{
    cat <<'HEADER'
"""
=============================================================================
Собранный код проекта (сгенерировано автоматически collect_project.sh)
=============================================================================

ВАЖНО:
  - Относительные импорты между модулями проекта удалены.
  - Все модули объединены в один файл (порядок — по эвристике).
  - Импорты из сторонних библиотек сохранены.
  - При необходимости порядок определений может требовать ручной правки.
=============================================================================
"""

HEADER

    for f in "${PY_FILES[@]}"; do
        rel="${f#"$PROJECT_DIR"/}"

        # Проверяем, есть ли в файле что-то кроме импортов
        # (грубая эвристика: ищем def/class/async def/присваивания на верхнем уровне)
        if ! grep -qE '^[[:space:]]*(def |class |async def |[a-zA-Z_][a-zA-Z0-9_]*[[:space:]]*=[[:space:]]*[^=])' "$f"; then
            # Файл, вероятно, содержит только импорты — пропускаем
            continue
        fi

        printf '\n\n# %s\n# Модуль: %s\n# %s\n\n' \
            "$(printf '=%.0s' {1..70})" \
            "$rel" \
            "$(printf '=%.0s' {1..70})"

        # Удаляем относительные импорты:
        #   from .foo import bar       → строка удаляется
        #   from . import baz          → строка удаляется
        #   from ..pkg import x        → строка удаляется
        #   from .pkg import (         → пропускаем весь блок до ")"
        #   import .foo                → строка удаляется
        awk '
            BEGIN { skipping = 0 }
            {
                # Уже внутри многострочного относительного импорта
                if (skipping) {
                    if ($0 ~ /\)[[:space:]]*$/) skipping = 0
                    next
                }
                # Начало многострочного относительного импорта
                if ($0 ~ /^[[:space:]]*from[[:space:]]+\.[^[:space:]]*[[:space:]]+import[[:space:]]+\(/) {
                    skipping = 1
                    next
                }
                # Однострочные относительные импорты
                if ($0 ~ /^[[:space:]]*from[[:space:]]+\.+[^[:space:]]*[[:space:]]+import[[:space:]]+/) next
                if ($0 ~ /^[[:space:]]*from[[:space:]]+\.+[[:space:]]+import[[:space:]]+/) next
                if ($0 ~ /^[[:space:]]*import[[:space:]]+\.+/) next
                print
            }
        ' "$f"

        printf '\n'
    done
} > "$OUTPUT_FILE"

SIZE=$(wc -c < "$OUTPUT_FILE")
echo
echo "Готово: $OUTPUT_FILE ($SIZE байт)"
