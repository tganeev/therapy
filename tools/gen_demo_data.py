#!/usr/bin/env python3
"""Генератор демо-данных кабинета врача (web/).

Прогоняет golden-фикстуры через эталонный movement-engine и собирает из
нескольких прогонов «сессии» пациентов с реалистичной динамикой качества.
Выход: web/src/data/demo.json — единственный источник данных демо-режима
фронта (см. docs/web-api-contract.md, web/README.md). build_demo() — чистая
детерминированная функция сборки; её же использует backend-сид
(server/scripts/seed_demo.py).

Даты в файле абсолютные относительно anchor_date (день генерации); фронтенд
при загрузке сдвигает их на «сегодня», поэтому демо не устаревает.
Запуск: python3 tools/gen_demo_data.py (нужен только stdlib + reference_engine).
"""

from __future__ import annotations

import json
import random
import sys
import uuid
from datetime import date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from reference_engine import MovementEngine  # noqa: E402

REPO = Path(__file__).resolve().parent.parent
SESSION_ID_NS = uuid.UUID("6f1d8a90-7cde-4b0e-9a1b-3d2f5c7e9a01")

DOCTOR = {
    "email": "demo@lfk.local",
    "password": "demo123",
    "full_name": "Смирнова Ольга Ивановна",
}

# Сценарии пациентов: программа + расписание сессий.
# Сессия = (упражнение, дней назад, список фикстур-прогонов).
# Набор фикстур задаёт «сюжет» пациента: рост качества, ошибки техники,
# перерывы в занятиях.
PATIENTS = [
    {
        "id": "p-anna",
        "full_name": "Иванова Анна Сергеевна",
        "birth_year": 1992,
        "program": {
            "id": "prg-knee-rehab",
            "title": "Реабилитация колена, недели 1–4",
            "assigned_days_ago": 18,
            "period_weeks": 4,
            "exercises": [
                {"exercise_id": "knee_flexion", "sessions_per_week": 5,
                 "target_reps": 10},
            ],
        },
        "sessions": [
            (17, "knee_flexion", ["012_partial_3reps", "014_noisy_3reps",
                                   "012_partial_3reps"]),
            (16, "knee_flexion", ["012_partial_3reps", "012_partial_3reps"]),
            (14, "knee_flexion", ["012_partial_3reps", "014_noisy_3reps",
                                   "011_perfect_3reps"]),
            (13, "knee_flexion", ["014_noisy_3reps", "012_partial_3reps",
                                   "011_perfect_3reps"]),
            (11, "knee_flexion", ["011_perfect_3reps", "012_partial_3reps",
                                   "011_perfect_3reps"]),
            (10, "knee_flexion", ["011_perfect_3reps", "014_noisy_3reps"]),
            (8, "knee_flexion", ["011_perfect_3reps", "011_perfect_3reps",
                                  "012_partial_3reps"]),
            (7, "knee_flexion", ["011_perfect_3reps", "011_perfect_3reps",
                                  "011_perfect_3reps"]),
            (5, "knee_flexion", ["011_perfect_3reps", "011_perfect_3reps",
                                  "014_noisy_3reps"]),
            (4, "knee_flexion", ["011_perfect_3reps", "011_perfect_3reps",
                                  "011_perfect_3reps"]),
            (2, "knee_flexion", ["011_perfect_3reps", "011_perfect_3reps",
                                  "011_perfect_3reps"]),
            (1, "knee_flexion", ["011_perfect_3reps", "011_perfect_3reps",
                                  "012_partial_3reps"]),
        ],
    },
    {
        "id": "p-dmitry",
        "full_name": "Петров Дмитрий Александрович",
        "birth_year": 1985,
        "program": {
            "id": "prg-shoulder",
            "title": "Восстановление отведения плеча",
            "assigned_days_ago": 21,
            "period_weeks": 4,
            "exercises": [
                {"exercise_id": "shoulder_abduction", "sessions_per_week": 4,
                 "target_reps": 8},
            ],
        },
        "sessions": [
            (20, "shoulder_abduction", ["102_partial_3reps",
                                         "101_perfect_3reps",
                                         "102_partial_3reps"]),
            (19, "shoulder_abduction", ["101_perfect_3reps",
                                         "102_partial_3reps"]),
            (17, "shoulder_abduction", ["101_perfect_3reps",
                                         "103_torso_lean",
                                         "101_perfect_3reps"]),
            (16, "shoulder_abduction", ["103_torso_lean",
                                         "101_perfect_3reps"]),
            (3, "shoulder_abduction", ["101_perfect_3reps",
                                        "101_perfect_3reps",
                                        "102_partial_3reps"]),
            (2, "shoulder_abduction", ["101_perfect_3reps",
                                        "101_perfect_3reps",
                                        "101_perfect_3reps"]),
        ],
    },
    {
        "id": "p-maria",
        "full_name": "Сидорова Мария Петровна",
        "birth_year": 1978,
        "program": {
            "id": "prg-general",
            "title": "Общая активность, приседы",
            "assigned_days_ago": 14,
            "period_weeks": 4,
            "exercises": [
                {"exercise_id": "squat", "sessions_per_week": 3,
                 "target_reps": 12},
            ],
        },
        "sessions": [
            (13, "squat", ["002_shallow_3reps", "005_noisy_3reps",
                            "002_shallow_3reps"]),
            (11, "squat", ["001_perfect_3reps", "002_shallow_3reps",
                            "005_noisy_3reps"]),
            (9, "squat", ["003_torso_tilt", "001_perfect_3reps",
                           "005_noisy_3reps"]),
            (6, "squat", ["006_frontal_valgus", "001_perfect_3reps",
                           "001_perfect_3reps"]),
            (4, "squat", ["005_noisy_3reps", "003_torso_tilt",
                           "001_perfect_3reps"]),
            (1, "squat", ["001_perfect_3reps", "900_real_2reps_20260917_2235",
                           "005_noisy_3reps"]),
        ],
    },
    {
        "id": "p-igor",
        "full_name": "Козлов Игорь Валерьевич",
        "birth_year": 2001,
        "program": {
            "id": "prg-knee-shoulder",
            "title": "Колено и плечо, поддерживающая фаза",
            "assigned_days_ago": 12,
            "period_weeks": 4,
            "exercises": [
                {"exercise_id": "knee_flexion", "sessions_per_week": 3,
                 "target_reps": 8},
                {"exercise_id": "shoulder_abduction", "sessions_per_week": 3,
                 "target_reps": 8},
            ],
        },
        "sessions": [
            (11, "knee_flexion", ["011_perfect_3reps", "012_partial_3reps",
                                   "013_tracking_dropout"]),
            (8, "shoulder_abduction", ["102_partial_3reps", "103_torso_lean"]),
            (8, "knee_flexion", ["012_partial_3reps", "014_noisy_3reps"]),
            (5, "knee_flexion", ["011_perfect_3reps", "012_partial_3reps",
                                  "011_perfect_3reps"]),
            (2, "shoulder_abduction", ["101_perfect_3reps",
                                        "102_partial_3reps",
                                        "103_torso_lean"]),
        ],
    },
    {
        "id": "p-elena",
        "full_name": "Новикова Елена Андреевна",
        "birth_year": 1996,
        "program": {
            "id": "prg-squat-start",
            "title": "Начальный этап: приседы",
            "assigned_days_ago": 2,
            "period_weeks": 4,
            "exercises": [
                {"exercise_id": "squat", "sessions_per_week": 3,
                 "target_reps": 10},
            ],
        },
        "sessions": [],
    },
]


def run_fixture(exercise: dict, pipeline: dict, fixture_path: Path):
    fixture = json.loads(fixture_path.read_text(encoding="utf-8"))
    engine = MovementEngine(exercise, pipeline, fixture)
    for frame in fixture["frames"]:
        engine.process_frame(frame)
    return engine


def merge_runs(runs: list[MovementEngine]) -> dict:
    """Собирает сессию из нескольких прогонов фикстур: сдвиг времени,
    перенумерация повторов, пересчёт сводки как в MovementEngine.summary()."""
    reps, technique = [], []
    technique_counts: dict[str, int] = {}
    lost_count = 0
    frames_total = frames_good = 0
    duration = 0.0
    for run in runs:
        offset = duration
        # У прогонов, участвующих в слиянии, кадры всегда были, поэтому
        # t_last_ms заполнен; None возможен только у «пустого» движка.
        duration += run.t_last_ms or 0.0
        frames_total += run.frames_total
        frames_good += run.frames_good
        lost_count += sum(1 for e in run.events if e["type"] == "tracking_lost")
        for event in run.events:
            if event["type"] == "rep_completed":
                event = dict(event, rep=len(reps) + 1,
                             t_start_ms=event["t_start_ms"] + offset,
                             t_end_ms=event["t_end_ms"] + offset)
                reps.append(event)
            elif event["type"] == "technique_event":
                event = dict(event, t_ms=event["t_ms"] + offset)
                technique.append(event)
                technique_counts[event["prompt_key"]] = \
                    technique_counts.get(event["prompt_key"], 0) + 1

    rom: dict[str, list] = {}
    for event in reps:
        for key, value in event["metrics"].items():
            rom.setdefault(key, []).append(round(value, 1))

    correct = sum(1 for e in reps if e["correct"])
    return {
        "summary": {
            "exercise_id": runs[0].cfg["id"],
            "total_reps": len(reps),
            "correct_reps": correct,
            "correct_ratio": round(correct / len(reps), 3) if reps else None,
            "rom": rom,
            "technique_counts": technique_counts,
            "tracking_lost_count": lost_count,
            "tracked_ratio": round(frames_good / frames_total, 3)
            if frames_total else None,
            "duration_ms": round(duration),
            "summary_state": "completed",
        },
        "reps": [
            {"rep": e["rep"], "t_start_ms": e["t_start_ms"],
             "t_end_ms": e["t_end_ms"], "correct": e["correct"],
             "metrics": e["metrics"], "errors": e["errors"]}
            for e in reps
        ],
        "technique_events": [
            {"rule": e["rule"], "prompt_key": e["prompt_key"],
             "severity": e["severity"], "t_ms": e["t_ms"]}
            for e in technique
        ],
    }


def build_demo(anchor: date | None = None) -> dict:
    """Собирает демо-данные (детерминированно), файл не пишет.

    `anchor` — «сегодня» для сдвигов дат (по умолчанию — фактическая дата).
    Возвращает dict: format_version, generated_by, anchor_date, doctor,
    patients, sessions.
    """
    rng = random.Random(42)
    pipeline = json.loads(
        (REPO / "configs" / "pipeline.json").read_text(encoding="utf-8"))
    exercise_cfg = {
        ex_id: json.loads((REPO / "exercises" / f"{ex_id}.json").read_text(
            encoding="utf-8"))
        for ex_id in ("squat", "knee_flexion", "shoulder_abduction")
    }
    fixture_cache: dict[tuple, MovementEngine] = {}

    def cached_run(ex_id: str, fixture_name: str) -> MovementEngine:
        key = (ex_id, fixture_name)
        if key not in fixture_cache:
            path = REPO / "fixtures" / ex_id / f"{fixture_name}.json"
            fixture_cache[key] = run_fixture(
                exercise_cfg[ex_id], pipeline, path)
        return fixture_cache[key]

    anchor = anchor or date.today()
    patients_out = []
    sessions_out = []
    for patient in PATIENTS:
        program = dict(patient["program"])
        assigned = anchor - timedelta(days=program.pop("assigned_days_ago"))
        program["assigned_at"] = assigned.isoformat()
        patients_out.append({
            "id": patient["id"],
            "full_name": patient["full_name"],
            "birth_year": patient["birth_year"],
            "program": program,
        })
        for days_ago, ex_id, fixture_names in patient["sessions"]:
            runs = [cached_run(ex_id, name) for name in fixture_names]
            merged = merge_runs(runs)
            hour = rng.randint(8, 19)
            minute = rng.choice((0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55))
            started = datetime.combine(
                anchor - timedelta(days=days_ago),
                datetime.min.time(),
            ) + timedelta(hours=hour, minutes=minute)
            session_id = str(uuid.uuid5(
                SESSION_ID_NS, f"{patient['id']}/{ex_id}/{days_ago}"))
            sessions_out.append({
                "id": session_id,
                "patient_id": patient["id"],
                "exercise_id": ex_id,
                "started_at": started.isoformat(),
                "device": "android",
                **merged,
            })

    sessions_out.sort(key=lambda s: s["started_at"], reverse=True)
    return {
        "format_version": 1,
        "generated_by": "tools/gen_demo_data.py",
        "anchor_date": anchor.isoformat(),
        "doctor": DOCTOR,
        "patients": patients_out,
        "sessions": sessions_out,
    }


def main() -> int:
    demo = build_demo()
    out = REPO / "web" / "src" / "data" / "demo.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps(demo, ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8")

    total_reps = sum(s["summary"]["total_reps"] for s in demo["sessions"])
    print(f"Пациентов: {len(demo['patients'])}, сессий: "
          f"{len(demo['sessions'])}, повторов всего: {total_reps}")
    print(f"Записано: {out} ({out.stat().st_size // 1024} КиБ)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
