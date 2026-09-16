#!/usr/bin/env python3
"""Генератор golden-фикстур приседа (docs/algo-spec.md §10).

Синтетическая 2D-кинематика в сагиттальной проекции (крайний случай ракурса —
коленный угол в проекции считается точно) и фронтальная сцена для проверки
правила «направление колена». Полностью детерминирован: одинаковые параметры —
одинаковый файл. Фикстуры коммитятся; ожидания (expected) заданы вручную.

Запуск:  python tools/gen_squat_fixtures.py           # перегенерировать всё
         python tools/gen_squat_fixtures.py 001 004    # только выбранные
"""

from __future__ import annotations

import json
import math
import random
import sys
from pathlib import Path

FPS = 30
W, H = 640, 480
VIS_OK = 0.95
VIS_LOST = 0.05

# Сагиттальная модель: лодыжка фиксирована, звенья бедро/голень/корпус.
ANKLE = (320.0, 440.0)
L_SHANK = 180.0
L_THIGH = 180.0
L_TORSO = 220.0
STAND_ANGLE = 170.0
STAND_TILT = 5.0
FOOT_OFFSET = (28.0, 32.0)  # foot_index относительно лодыжки (вперёд-вниз)


def smooth(u: float) -> float:
    """Плавный профиль 0→1 (косинусный ease-in-out)."""
    return (1.0 - math.cos(math.pi * u)) / 2.0


def sagittal_points(knee_angle_deg: float, torso_tilt_deg: float):
    """Точки A-лодыжка, K-колено, H-бедро, S-плечо по углам α/β/γ.

    θ_knee = 180° − (α + β): голень наклонена вперёд на α, бедро назад на β;
    корпус наклонён вперёд на γ (наклон от вертикали = признак torso_tilt).
    """
    bend = 180.0 - knee_angle_deg
    alpha = 0.35 * bend
    beta = 0.65 * bend
    a = ANKLE
    k = (a[0] + L_SHANK * math.sin(math.radians(alpha)),
         a[1] - L_SHANK * math.cos(math.radians(alpha)))
    h = (k[0] - L_THIGH * math.sin(math.radians(beta)),
         k[1] - L_THIGH * math.cos(math.radians(beta)))
    s = (h[0] + L_TORSO * math.sin(math.radians(torso_tilt_deg)),
         h[1] - L_TORSO * math.cos(math.radians(torso_tilt_deg)))
    return a, k, h, s


def landmarks_from_points(a, k, h, s, foot=None) -> dict:
    """Сагиттальная проекция: левые/правые точки совпадают."""
    foot = foot or (a[0] + FOOT_OFFSET[0], a[1] + FOOT_OFFSET[1])
    return {
        "left_hip": h, "right_hip": h,
        "left_knee": k, "right_knee": k,
        "left_ankle": a, "right_ankle": a,
        "left_shoulder": s, "right_shoulder": s,
        "left_foot_index": foot, "right_foot_index": foot,
    }


def sagittal_frames(segments: list, dropout: list, sigma: float, seed: int):
    """segments: [{'kind': 'stand'|'descend'|'bottom'|'ascend', 'dur': s,
    'to': θ_target, 'tilt': γ_target}]. dropout: [(t0, t1)] в секундах."""
    rng = random.Random(seed)
    frames, t, theta, tilt = [], 0.0, STAND_ANGLE, STAND_TILT
    prev = None
    for seg in segments:
        theta_start, tilt_start = theta, tilt
        n_frames = int(round(seg["dur"] * FPS))
        for i in range(n_frames):
            u = (i + 1) / n_frames
            kind = seg["kind"]
            if kind == "stand":
                theta, tilt = STAND_ANGLE, STAND_TILT
            elif kind == "hold":
                theta, tilt = seg["to"], seg.get("tilt", STAND_TILT)
            elif kind == "move":
                # плавный переход от текущего угла к seg["to"]
                s = smooth(u)
                theta = theta_start + (seg["to"] - theta_start) * s
                tilt = tilt_start + (seg.get("tilt", tilt_start) - tilt_start) * s
            elif kind == "descend":
                s = smooth(u)
                theta = STAND_ANGLE - (STAND_ANGLE - seg["to"]) * s
                tilt = STAND_TILT + (seg.get("tilt", STAND_TILT) - STAND_TILT) * s
            elif kind == "bottom":
                theta, tilt = seg["to"], seg.get("tilt", STAND_TILT)
            elif kind == "ascend":
                s = smooth(u)
                theta = seg["to"] + (STAND_ANGLE - seg["to"]) * s
                tilt = seg.get("tilt", STAND_TILT) + (STAND_TILT - seg.get("tilt", STAND_TILT)) * s
            else:
                raise ValueError(kind)

            points = landmarks_from_points(*sagittal_points(theta, tilt))
            if sigma:
                points = {
                    name: (x + rng.gauss(0, sigma), y + rng.gauss(0, sigma))
                    for name, (x, y) in points.items()
                }
            landmarks = {
                name: [round(x / W, 5), round(y / H, 5), 0.0, VIS_OK]
                for name, (x, y) in points.items()
            }
            if any(t0 <= t < t1 for t0, t1 in dropout):
                # поза «потеряна»: позиции заморожены, видимость низкая
                landmarks = {
                    name: [p[0], p[1], 0.0, VIS_LOST] for name, p in prev.items()
                }
            prev = landmarks
            frames.append({"t_ms": int(round(t * 1000)), "landmarks": landmarks})
            t += 1.0 / FPS
    return frames


def frontal_valgus_frames(sigma: float, seed: int):
    """Стоя фронтально; колени «заваливаются» внутрь и возвращаются."""
    rng = random.Random(seed)
    hips = (300.0, 260.0), (340.0, 260.0)
    shoulders = (290.0, 140.0), (350.0, 140.0)
    ankles = (295.0, 440.0), (345.0, 440.0)
    feet = (298.0, 478.0), (342.0, 478.0)
    knees_base = (305.0, 350.0), (335.0, 350.0)
    cave_in = (17.0, -13.0)  # смещение левого/правого колена к средней линии

    phases = [("stand", 1.0), ("cave", 0.8), ("hold", 1.2), ("return", 0.8), ("stand", 1.0)]
    frames, t = [], 0.0
    for kind, dur in phases:
        n_frames = int(round(dur * FPS))
        for i in range(n_frames):
            u = smooth((i + 1) / n_frames)
            w = {"stand": 0.0, "cave": u, "hold": 1.0, "return": 1.0 - u}[kind]
            knees = (
                (knees_base[0][0] + cave_in[0] * w, knees_base[0][1]),
                (knees_base[1][0] + cave_in[1] * w, knees_base[1][1]),
            )
            points = {
                "left_hip": hips[0], "right_hip": hips[1],
                "left_knee": knees[0], "right_knee": knees[1],
                "left_ankle": ankles[0], "right_ankle": ankles[1],
                "left_shoulder": shoulders[0], "right_shoulder": shoulders[1],
                "left_foot_index": feet[0], "right_foot_index": feet[1],
            }
            if sigma:
                points = {
                    name: (x + rng.gauss(0, sigma), y + rng.gauss(0, sigma))
                    for name, (x, y) in points.items()
                }
            landmarks = {
                name: [round(x / W, 5), round(y / H, 5), 0.0, VIS_OK]
                for name, (x, y) in points.items()
            }
            frames.append({"t_ms": int(round(t * 1000)), "landmarks": landmarks})
            t += 1.0 / FPS
    return frames


def cycle(to: float, tilt: float) -> list:
    return [
        {"kind": "descend", "dur": 1.2, "to": to, "tilt": tilt},
        {"kind": "bottom", "dur": 0.3, "to": to, "tilt": tilt},
        {"kind": "ascend", "dur": 1.2, "to": to, "tilt": tilt},
        {"kind": "stand", "dur": 0.7},
    ]


SCENARIOS = {
    "001_perfect_3reps": {
        "view": "sagittal",
        "type": "sagittal",
        "segments": [{"kind": "stand", "dur": 0.6}] + cycle(80, 8) * 3,
        "dropout": [], "sigma": 0.0, "seed": 0,
        "expected": {
            "rep_count": 3, "reps_correct": [True, True, True],
            "metrics": {"knee_angle_min": [81, 81, 81]},
            "metrics_tolerance": 4,
        },
    },
    "002_shallow_3reps": {
        "view": "sagittal",
        "type": "sagittal",
        "segments": [{"kind": "stand", "dur": 0.6}] + cycle(100, 8) * 3,
        "dropout": [], "sigma": 0.0, "seed": 0,
        "expected": {
            "rep_count": 3, "reps_correct": [False, False, False],
            "metrics": {"knee_angle_min": [100, 100, 100]},
            "metrics_tolerance": 4,
        },
    },
    "003_torso_tilt": {
        "view": "sagittal",
        "type": "sagittal",
        "segments": [{"kind": "stand", "dur": 0.6}] + cycle(80, 38) * 3,
        "dropout": [], "sigma": 0.0, "seed": 0,
        "expected": {
            "rep_count": 3, "reps_correct": [True, True, True],
            "technique_events": {"torso": [2, 4]},
            "metrics": {"knee_angle_min": [81, 81, 81]},
            "metrics_tolerance": 4,
        },
    },
    "004_tracking_dropout": {
        "view": "sagittal",
        "type": "sagittal",
        "segments": (
            [{"kind": "stand", "dur": 0.6}]
            + cycle(80, 8)                      # реп 1
            + [{"kind": "stand", "dur": 0.5}]
            + cycle(80, 8)                      # реп 2 — сорван потерей трекинга
            + cycle(80, 8) * 2                  # репы 3 и 4
        ),
        "dropout": [(5.1, 7.4)], "sigma": 0.0, "seed": 0,
        "expected": {
            "rep_count": 3, "reps_correct": [True, True, True],
            "tracking_lost_count": 1,
            "metrics": {"knee_angle_min": [81, 81, 81]},
            "metrics_tolerance": 4,
        },
    },
    "005_noisy_3reps": {
        "view": "sagittal",
        "type": "sagittal",
        "segments": [{"kind": "stand", "dur": 0.6}] + cycle(80, 8) * 3,
        "dropout": [], "sigma": 0.003, "seed": 42,
        "expected": {
            "rep_count": 3, "reps_correct": [True, True, True],
            "metrics": {"knee_angle_min": [81, 81, 81]},
            "metrics_tolerance": 4,
        },
    },
    "006_frontal_valgus": {
        "view": "frontal",
        "type": "frontal",
        "sigma": 0.0, "seed": 0,
        "expected": {
            "rep_count": 0,
            "technique_events": {"knee_direction": [1, 2]},
        },
    },
}


def main(argv=None) -> int:
    wanted = set(argv or sys.argv[1:])
    out_dir = Path("fixtures/squat")
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, params in SCENARIOS.items():
        if wanted and not any(name.startswith(w) for w in wanted):
            continue
        if params["type"] == "sagittal":
            frames = sagittal_frames(
                params["segments"], params["dropout"], params["sigma"], params["seed"])
        else:
            frames = frontal_valgus_frames(params["sigma"], params["seed"])
        fixture = {
            "format_version": 1,
            "exercise": "squat",
            "view": params["view"],
            "width": W,
            "height": H,
            "fps": FPS,
            "generated_by": "tools/gen_squat_fixtures.py",
            "params": {k: v for k, v in params.items()
                       if k not in ("type", "segments")},
            "expected": params["expected"],
            "frames": frames,
        }
        path = out_dir / f"{name}.json"
        path.write_text(
            json.dumps(fixture, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8")
        print(f"{path}: {len(frames)} кадров, "
              f"{path.stat().st_size // 1024} КБ")
    return 0


if __name__ == "__main__":
    sys.exit(main())
