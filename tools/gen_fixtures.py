#!/usr/bin/env python3
"""Генератор golden-фикстур упражнений (docs/algo-spec.md §10).

Синтетическая 2D-кинематика, полностью детерминированная: одинаковые
параметры — одинаковый файл. Фикстуры коммитятся; ожидания (expected)
заданы вручную.

Модели:
  sagittal  — сагиттальная проекция, двухзвенная цепочка «бедро-голень»
              (присед, сгибание колена): угол hip-knee-ankle задаётся точно;
  abduction — фронтальная проекция, подъём руки из положения «вниз»
              (отведение плеча): угол плечо-корпус ≈ φ + ~4°;

Запуск:  python tools/gen_fixtures.py                # все упражнения
         python tools/gen_fixtures.py squat 004      # фильтр по имени/упражнению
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


def smooth(u: float) -> float:
    """Плавный профиль 0→1 (косинусный ease-in-out)."""
    return (1.0 - math.cos(math.pi * u)) / 2.0


# --------------------------------------------------------------------------
# Сагиттальная модель: лодыжка фиксирована, звенья бедро/голень/корпус.
# θ_knee = 180° − (α + β): голень наклонена вперёд на α, бедро назад на β;
# γ — наклон корпуса от вертикали (признак torso_tilt).
# --------------------------------------------------------------------------

ANKLE = (320.0, 440.0)
L_SHANK = 180.0
L_THIGH = 180.0
L_TORSO = 220.0
STAND_ANGLE = 170.0
STAND_TILT = 5.0
FOOT_OFFSET = (28.0, 32.0)  # foot_index относительно лодыжки (вперёд-вниз)


def sagittal_points(knee_angle_deg: float, torso_tilt_deg: float):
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


def sagittal_cycle(to: float, tilt: float) -> list:
    return [
        {"kind": "descend", "dur": 1.2, "to": to, "tilt": tilt},
        {"kind": "bottom", "dur": 0.3, "to": to, "tilt": tilt},
        {"kind": "ascend", "dur": 1.2, "to": to, "tilt": tilt},
        {"kind": "stand", "dur": 0.7},
    ]


def sagittal_frames(segments: list, dropout: list, sigma: float, seed: int):
    """Виды сегментов: stand / hold / move / descend / bottom / ascend."""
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
            frame = emit_frame(t, points, dropout, sigma, rng, prev)
            prev = frame["landmarks"]
            frames.append(frame)
            t += 1.0 / FPS
    return frames


# --------------------------------------------------------------------------
# Фронтальная модель отведения плеча: правая рука на экране слева
# (камера фронтально), φ — подъём руки от «вниз», lean — наклон корпуса
# В СТОРОНУ поднимаемой руки (экрано-лево, завышает угол — компенсация).
# --------------------------------------------------------------------------

R_SHOULDER = (290.0, 170.0)
L_SHOULDER = (350.0, 170.0)
R_HIP = (300.0, 300.0)
L_HIP = (340.0, 300.0)
ARM_LEN = 150.0


def abduction_points(phi_deg: float, lean_px: float) -> dict:
    lean = (-lean_px, 0.0)
    rs = (R_SHOULDER[0] + lean[0], R_SHOULDER[1])
    ls = (L_SHOULDER[0] + lean[0], L_SHOULDER[1])
    phi = math.radians(phi_deg)
    re = (rs[0] - ARM_LEN * math.sin(phi), rs[1] + ARM_LEN * math.cos(phi))
    le = (L_SHOULDER[0] + 10.0, L_SHOULDER[1] + ARM_LEN)  # левая рука висит
    return {
        "left_shoulder": ls, "right_shoulder": rs,
        "left_hip": L_HIP, "right_hip": R_HIP,
        "left_elbow": le, "right_elbow": re,
    }


def abduction_cycle(phi: float, lean: float = 0.0) -> list:
    return [
        {"kind": "raise", "dur": 1.2, "to": phi, "lean": lean},
        {"kind": "top", "dur": 0.3, "to": phi, "lean": lean},
        {"kind": "lower", "dur": 1.2, "to": phi, "lean": lean},
        {"kind": "stand", "dur": 0.7},
    ]


def abduction_frames(segments: list, dropout: list, sigma: float, seed: int):
    """Виды сегментов: stand / hold / move / raise / top / lower."""
    rng = random.Random(seed)
    frames, t, phi, lean = [], 0.0, 0.0, 0.0
    prev = None
    for seg in segments:
        phi_start, lean_start = phi, lean
        n_frames = int(round(seg["dur"] * FPS))
        for i in range(n_frames):
            u = (i + 1) / n_frames
            kind = seg["kind"]
            if kind == "stand":
                phi, lean = 0.0, 0.0
            elif kind in ("hold", "top"):
                phi, lean = seg["to"], seg.get("lean", 0.0)
            elif kind in ("move", "raise", "lower"):
                s = smooth(u)
                phi = phi_start + (seg["to"] - phi_start) * s
                lean = lean_start + (seg.get("lean", 0.0) - lean_start) * s
            else:
                raise ValueError(kind)

            points = abduction_points(phi, lean)
            frame = emit_frame(t, points, dropout, sigma, rng, prev)
            prev = frame["landmarks"]
            frames.append(frame)
            t += 1.0 / FPS
    return frames


# --------------------------------------------------------------------------
# Общая сборка кадра: шум, dropout, нормализация.
# --------------------------------------------------------------------------


def emit_frame(t, points, dropout, sigma, rng, prev_landmarks):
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
        landmarks = {name: [p[0], p[1], 0.0, VIS_LOST]
                     for name, p in prev_landmarks.items()}
    return {"t_ms": int(round(t * 1000)), "landmarks": landmarks}


# --------------------------------------------------------------------------
# Сценарии. У приседа dropout в середине 2-го цикла (после start_rep,
# аннулируется потерей); у остальных — раньше (до start_rep, сброс из фазы).
# --------------------------------------------------------------------------

SCENARIOS = {
    "squat": {
        "001_perfect_3reps": {
            "view": "sagittal", "type": "sagittal",
            "segments": [{"kind": "stand", "dur": 0.6}] + sagittal_cycle(80, 8) * 3,
            "dropout": [], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "metrics": {"knee_angle_min": [81, 81, 81]},
                "metrics_tolerance": 4,
            },
        },
        "002_shallow_3reps": {
            "view": "sagittal", "type": "sagittal",
            "segments": [{"kind": "stand", "dur": 0.6}] + sagittal_cycle(100, 8) * 3,
            "dropout": [], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [False, False, False],
                "metrics": {"knee_angle_min": [100, 100, 100]},
                "metrics_tolerance": 4,
            },
        },
        "003_torso_tilt": {
            "view": "sagittal", "type": "sagittal",
            "segments": [{"kind": "stand", "dur": 0.6}] + sagittal_cycle(80, 38) * 3,
            "dropout": [], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "technique_events": {"torso": [2, 4]},
                "metrics": {"knee_angle_min": [81, 81, 81]},
                "metrics_tolerance": 4,
            },
        },
        "004_tracking_dropout": {
            "view": "sagittal", "type": "sagittal",
            "segments": (
                [{"kind": "stand", "dur": 0.6}]
                + sagittal_cycle(80, 8)                    # реп 1
                + [{"kind": "stand", "dur": 0.5}]
                + sagittal_cycle(80, 8)                    # реп 2 — сорван
                + sagittal_cycle(80, 8) * 2                # репы 3 и 4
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
            "view": "sagittal", "type": "sagittal",
            "segments": [{"kind": "stand", "dur": 0.6}] + sagittal_cycle(80, 8) * 3,
            "dropout": [], "sigma": 0.003, "seed": 42,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "metrics": {"knee_angle_min": [81, 81, 81]},
                "metrics_tolerance": 4,
            },
        },
        "006_frontal_valgus": {
            "view": "frontal", "type": "frontal_valgus",
            "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 0,
                "technique_events": {"knee_direction": [1, 2]},
            },
        },
    },
    "knee_flexion": {
        "011_perfect_3reps": {
            "view": "sagittal", "type": "sagittal",
            "segments": [{"kind": "stand", "dur": 0.6}] + sagittal_cycle(40, 8) * 3,
            "dropout": [], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "metrics": {"knee_angle_min": [41, 41, 41]},
                "metrics_tolerance": 4,
            },
        },
        "012_partial_3reps": {
            "view": "sagittal", "type": "sagittal",
            "segments": [{"kind": "stand", "dur": 0.6}] + sagittal_cycle(55, 8) * 3,
            "dropout": [], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [False, False, False],
                "metrics": {"knee_angle_min": [55, 55, 55]},
                "metrics_tolerance": 4,
            },
        },
        "013_tracking_dropout": {
            "view": "sagittal", "type": "sagittal",
            "segments": (
                [{"kind": "stand", "dur": 0.6}]
                + sagittal_cycle(40, 8)
                + [{"kind": "stand", "dur": 0.5}]
                + sagittal_cycle(40, 8)                    # сорван в фазе FLEXING
                + sagittal_cycle(40, 8) * 2
            ),
            "dropout": [(4.8, 7.1)], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "tracking_lost_count": 1,
                "metrics": {"knee_angle_min": [41, 41, 41]},
                "metrics_tolerance": 4,
            },
        },
        "014_noisy_3reps": {
            "view": "sagittal", "type": "sagittal",
            "segments": [{"kind": "stand", "dur": 0.6}] + sagittal_cycle(40, 8) * 3,
            "dropout": [], "sigma": 0.003, "seed": 42,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "metrics": {"knee_angle_min": [41, 41, 41]},
                "metrics_tolerance": 4,
            },
        },
    },
    "shoulder_abduction": {
        "101_perfect_3reps": {
            "view": "frontal", "type": "abduction",
            "segments": [{"kind": "stand", "dur": 0.6}] + abduction_cycle(95) * 3,
            "dropout": [], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "metrics": {"arm_torso_angle_max": [99, 99, 99]},
                "metrics_tolerance": 4,
            },
        },
        "102_partial_3reps": {
            "view": "frontal", "type": "abduction",
            "segments": [{"kind": "stand", "dur": 0.6}] + abduction_cycle(80) * 3,
            "dropout": [], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [False, False, False],
                "metrics": {"arm_torso_angle_max": [84, 84, 84]},
                "metrics_tolerance": 4,
            },
        },
        "103_torso_lean": {
            "view": "frontal", "type": "abduction",
            "segments": [{"kind": "stand", "dur": 0.6}] + abduction_cycle(95, 45) * 3,
            "dropout": [], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "technique_events": {"torso": [2, 4]},
                "metrics": {"arm_torso_angle_max": [118, 118, 118]},
                "metrics_tolerance": 5,
            },
        },
        "104_tracking_dropout": {
            "view": "frontal", "type": "abduction",
            "segments": (
                [{"kind": "stand", "dur": 0.6}]
                + abduction_cycle(95)
                + [{"kind": "stand", "dur": 0.5}]
                + abduction_cycle(95)                      # сорван в фазе ABDUCTING
                + abduction_cycle(95) * 2
            ),
            "dropout": [(4.8, 7.1)], "sigma": 0.0, "seed": 0,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "tracking_lost_count": 1,
                "metrics": {"arm_torso_angle_max": [99, 99, 99]},
                "metrics_tolerance": 4,
            },
        },
        "105_noisy_3reps": {
            "view": "frontal", "type": "abduction",
            "segments": [{"kind": "stand", "dur": 0.6}] + abduction_cycle(95) * 3,
            "dropout": [], "sigma": 0.003, "seed": 42,
            "expected": {
                "rep_count": 3, "reps_correct": [True, True, True],
                "metrics": {"arm_torso_angle_max": [99, 99, 99]},
                "metrics_tolerance": 4,
            },
        },
    },
}


def frontal_valgus_frames(sigma: float, seed: int):
    """Присед-экран: стоя фронтально, колени «заваливаются» внутрь."""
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
            frames.append(emit_frame(t, points, [], sigma, rng, None))
            t += 1.0 / FPS
    return frames


def build_frames(params):
    if params["type"] == "sagittal":
        return sagittal_frames(
            params["segments"], params["dropout"], params["sigma"], params["seed"])
    if params["type"] == "abduction":
        return abduction_frames(
            params["segments"], params["dropout"], params["sigma"], params["seed"])
    if params["type"] == "frontal_valgus":
        return frontal_valgus_frames(params["sigma"], params["seed"])
    raise ValueError(params["type"])


def main(argv=None) -> int:
    wanted = list(argv if argv is not None else sys.argv[1:])
    total = 0
    for exercise, scenarios in SCENARIOS.items():
        out_dir = Path("fixtures") / exercise
        for name, params in scenarios.items():
            if wanted and not any(name.startswith(w) or w == exercise for w in wanted):
                continue
            out_dir.mkdir(parents=True, exist_ok=True)
            fixture = {
                "format_version": 1,
                "exercise": exercise,
                "view": params["view"],
                "width": W,
                "height": H,
                "fps": FPS,
                "generated_by": "tools/gen_fixtures.py",
                "params": {k: v for k, v in params.items()
                           if k not in ("type", "segments")},
                "expected": params["expected"],
                "frames": build_frames(params),
            }
            path = out_dir / f"{name}.json"
            path.write_text(
                json.dumps(fixture, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8")
            print(f"{path}: {len(fixture['frames'])} кадров, "
                  f"{path.stat().st_size // 1024} КБ")
            total += 1
    print(f"Итого: {total} фикстур")
    return 0


if __name__ == "__main__":
    sys.exit(main())
