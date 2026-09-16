#!/usr/bin/env python3
"""Юнит-тесты эталонного movement-engine (docs/algo-spec.md).

Запуск из корня репозитория:
    venv/bin/python -m unittest discover -s tests -v
"""

from __future__ import annotations

import json
import math
import random
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))

import gen_fixtures as gen  # noqa: E402
from reference_engine import (  # noqa: E402
    OneEuroScalar, angle_deg, check_fixture, point_line_offset,
    run_fixture, tilt_from_vertical_deg,
)

FPS = gen.FPS


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def make_engine(session=None):
    from reference_engine import MovementEngine
    exercise = load("exercises/squat.json")
    pipeline = load("configs/pipeline.json")
    session = {"width": 640, "height": 480, "view": "sagittal", **(session or {})}
    return MovementEngine(exercise, pipeline, session)


def run_segments(segments, dropout=()):
    """Прогоняет сегменты через движок, возвращает (engine, кадры)."""
    from reference_engine import MovementEngine
    frames = gen.sagittal_frames(list(segments), list(dropout), sigma=0.0, seed=0)
    engine = make_engine()
    for frame in frames:
        engine.process_frame(frame)
    return engine, frames


def events_of(engine, type_):
    return [e for e in engine.events if e["type"] == type_]


# ---------------------------------------------------------------- геометрия


class GeometryTests(unittest.TestCase):

    def test_angle_right(self):
        self.assertAlmostEqual(angle_deg(1, 0, 0, 0, 0, 1), 90.0)

    def test_angle_collinear(self):
        self.assertAlmostEqual(angle_deg(0, 0, 1, 1, 2, 2), 180.0, delta=1e-4)

    def test_angle_symmetric(self):
        # точка b в вершине равнобедренного треугольника
        self.assertAlmostEqual(angle_deg(-1, 1, 0, 0, 1, 1), 90.0)

    def test_tilt_vertical_and_horizontal(self):
        self.assertAlmostEqual(tilt_from_vertical_deg((1, 5), (1, 1)), 0.0)
        self.assertAlmostEqual(tilt_from_vertical_deg((0, 1), (5, 1)), 90.0)
        self.assertAlmostEqual(tilt_from_vertical_deg((0, 0), (3, 3)), 45.0)

    def test_point_line_offset(self):
        line_a, line_b = (0.0, 0.0), (0.0, 10.0)  # вертикаль
        self.assertAlmostEqual(point_line_offset((0.0, 5.0), line_a, line_b), 0.0)
        # отклонение 5 при норме dist(point, a) = hypot(5, 5)
        self.assertAlmostEqual(
            point_line_offset((5.0, 5.0), line_a, line_b), 5.0 / math.hypot(5.0, 5.0))


# ---------------------------------------------------------------- One Euro


class OneEuroTests(unittest.TestCase):

    def test_first_frame_passthrough(self):
        f = OneEuroScalar(1.2, 0.05, 1.0)
        self.assertEqual(f.filter(0.0, 0.42), 0.42)

    def test_converges_to_constant(self):
        f = OneEuroScalar(1.2, 0.05, 1.0)
        out = [f.filter(t / 30.0, 0.42) for t in range(60)]
        self.assertLess(abs(out[-1] - 0.42), 1e-3)

    def test_noise_attenuation(self):
        rng = random.Random(7)
        f = OneEuroScalar(1.2, 0.05, 1.0)
        raw = [0.5 + rng.gauss(0, 0.01) for _ in range(300)]
        out = [f.filter(i / 30.0, x) for i, x in enumerate(raw)]
        var_raw = sum((x - 0.5) ** 2 for x in raw[10:]) / len(raw[10:])
        var_out = sum((x - 0.5) ** 2 for x in out[10:]) / len(out[10:])
        self.assertLess(var_out, var_raw * 0.6)


# ---------------------------------------------------------------- конфиги


class ConfigTests(unittest.TestCase):

    def test_exercise_configs_match_schema(self):
        try:
            import jsonschema
        except ImportError:
            self.skipTest("jsonschema не установлен")
        configs = [p for p in (ROOT / "exercises").glob("*.json")
                   if not p.name.endswith(".schema.json")]
        self.assertGreaterEqual(len(configs), 3, "ожидались конфиги трёх упражнений")
        for path in configs:
            with self.subTest(config=path.name):
                jsonschema.validate(
                    json.loads(path.read_text(encoding="utf-8")),
                    load("exercises/exercise-config.schema.json"))

    def test_fixture_files_pass(self):
        pipeline = load("configs/pipeline.json")
        fixtures = sorted((ROOT / "fixtures").glob("*/*.json"))
        self.assertGreaterEqual(len(fixtures), 15, "golden-фикстуры не сгенерированы")
        for path in fixtures:
            with self.subTest(fixture=path.name):
                exercise_id = json.loads(
                    path.read_text(encoding="utf-8"))["exercise"]
                exercise = load(f"exercises/{exercise_id}.json")
                problems = check_fixture(exercise, pipeline,
                                         json.loads(path.read_text(encoding="utf-8")))
                self.assertEqual(problems, [], path.name)


# ---------------------------------------------------------------- поведение


class TrackingTests(unittest.TestCase):

    def test_brief_dropout_does_not_lose_tracking(self):
        segments = [{"kind": "stand", "dur": 0.6}] + gen.sagittal_cycle(80, 8)
        engine, _ = run_segments(segments, dropout=[(1.2, 1.4)])  # 200 мс < 500 мс
        self.assertEqual(events_of(engine, "tracking_lost"), [])
        self.assertEqual(len(events_of(engine, "rep_completed")), 1)

    def test_long_dropout_annuls_active_rep(self):
        # dropout накрывает нижнюю и восходящую фазу единственного цикла
        segments = [{"kind": "stand", "dur": 0.6}] + gen.sagittal_cycle(80, 8)
        engine, _ = run_segments(segments, dropout=[(2.0, 3.2)])
        self.assertEqual(len(events_of(engine, "tracking_lost")), 1)
        self.assertEqual(len(events_of(engine, "tracking_recovered")), 1)
        self.assertEqual(events_of(engine, "rep_completed"), [])

    def test_recovery_resumes_counting(self):
        # dropout накрывает низ и подъём первого цикла; второй — засчитан
        segments = (
            [{"kind": "stand", "dur": 0.6}] + gen.sagittal_cycle(80, 8)
            + [{"kind": "stand", "dur": 0.5}] + gen.sagittal_cycle(80, 8)
        )
        engine, _ = run_segments(segments, dropout=[(1.9, 3.1)])
        reps = events_of(engine, "rep_completed")
        self.assertEqual(len(reps), 1)  # первый цикл сорван, второй засчитан
        self.assertTrue(reps[0]["correct"])


class FsmTests(unittest.TestCase):

    def test_descend_timeout_resets_without_rep(self):
        segments = [{"kind": "stand", "dur": 1.0},
                    {"kind": "hold", "dur": 11.0, "to": 130}]  # зависли в DESCENDING
        engine, _ = run_segments(segments)
        resets = [e for e in events_of(engine, "fsm_reset")
                  if e["reason"] == "timeout"]
        self.assertEqual(len(resets), 1)
        self.assertEqual(events_of(engine, "rep_completed"), [])

    def test_partial_stand_does_not_complete_rep(self):
        segments = (
            [{"kind": "stand", "dur": 0.6}]
            + [{"kind": "descend", "dur": 1.2, "to": 85, "tilt": 8},
               {"kind": "bottom", "dur": 0.3, "to": 85, "tilt": 8},
               {"kind": "hold", "dur": 1.5, "to": 150},       # не встал до конца
               {"kind": "move", "dur": 1.0, "to": 85, "tilt": 8},  # снова вниз
               {"kind": "bottom", "dur": 0.3, "to": 85, "tilt": 8},
               {"kind": "ascend", "dur": 1.2, "to": 85, "tilt": 8},
               {"kind": "stand", "dur": 0.5}]
        )
        engine, _ = run_segments(segments)
        reps = events_of(engine, "rep_completed")
        self.assertEqual(len(reps), 1)
        self.assertTrue(reps[0]["correct"])
        # реп охватывает оба «провала» — минимум по агрегату
        self.assertAlmostEqual(reps[0]["metrics"]["knee_angle_min"], 85.0, delta=2.0)

    def test_stand_debounce_needs_three_frames(self):
        # реп завершается ровно на 3-м ПОДРЯД кадре со стойкой (>=160°)
        engine = make_engine()
        state = {"t": 0.0}

        def feed(theta, tilt=8.0):
            a, k, h, s = gen.sagittal_points(theta, tilt)
            pts = gen.landmarks_from_points(a, k, h, s)
            frame = {
                "t_ms": int(state["t"] * 1000),
                "landmarks": {n: [x / 640, y / 480, 0, 0.95]
                              for n, (x, y) in pts.items()},
            }
            state["t"] += 1.0 / FPS
            return engine.process_frame(frame)

        def ramp(a, b, dur):
            n = int(round(dur * FPS))
            for i in range(n):
                feed(a + (b - a) * gen.smooth((i + 1) / n))

        for _ in range(int(0.6 * FPS)):
            feed(170)
        ramp(170, 85, 1.2)
        for _ in range(int(0.3 * FPS)):
            feed(85)
        ramp(85, 150, 0.6)
        for _ in range(int(0.7 * FPS)):
            feed(150)
        self.assertEqual(events_of(engine, "rep_completed"), [])  # не встал

        consecutive, fired_at = 0, None
        watch_frames = []
        n = int(round(0.8 * FPS))
        for i in range(n):  # медленный подъём 150 -> 170, фильтр успевает
            watch_frames.append(150 + 20 * gen.smooth((i + 1) / n))
        watch_frames.extend([170.0] * int(1.0 * FPS))
        for theta in watch_frames:
            result = feed(theta)
            angle = result["features"]["knee_angle"]
            consecutive = consecutive + 1 if angle is not None and angle >= 160 else 0
            if fired_at is None and events_of(engine, "rep_completed"):
                fired_at = consecutive
        self.assertEqual(len(events_of(engine, "rep_completed")), 1)
        self.assertEqual(fired_at, 3)  # засчитан на 3-м кадре условия, не раньше


class TechniqueRuleTests(unittest.TestCase):

    def test_torso_tilt_cooldown(self):
        segments = [{"kind": "hold", "dur": 9.0, "to": 170, "tilt": 40}]
        engine, _ = run_segments(segments)
        events = events_of(engine, "technique_event")
        self.assertGreaterEqual(len(events), 2)
        self.assertLessEqual(len(events), 3)
        for prev, cur in zip(events, events[1:]):
            self.assertGreaterEqual(cur["t_ms"] - prev["t_ms"], 3900)
        self.assertTrue(all(e["prompt_key"] == "torso" for e in events))

    def test_knee_direction_skipped_in_sagittal_view(self):
        # правило «направление колена» активно только во фронтальном ракурсе
        segments = [{"kind": "hold", "dur": 3.0, "to": 170, "tilt": 5}]
        engine, _ = run_segments(segments)
        self.assertEqual(events_of(engine, "technique_event"), [])

    def test_summary_shape(self):
        segments = [{"kind": "stand", "dur": 0.6}] + gen.sagittal_cycle(80, 8) * 2
        engine, _ = run_segments(segments)
        summary = engine.summary()
        self.assertEqual(summary["reps"], 2)
        self.assertEqual(summary["correct_reps"], 2)
        self.assertEqual(summary["correct_ratio"], 1.0)
        self.assertIn("knee_angle_min", summary["rom"])
        self.assertGreaterEqual(summary["tracked_ratio"], 0.99)


class CrossPlatformContractTests(unittest.TestCase):
    """Контракт события/метрики, на который опираются Kotlin- и TS-порты."""

    def test_rep_event_fields(self):
        segments = [{"kind": "stand", "dur": 0.6}] + gen.sagittal_cycle(80, 8)
        engine, _ = run_segments(segments)
        rep = events_of(engine, "rep_completed")[0]
        self.assertEqual(
            set(rep),
            {"type", "rep", "t_start_ms", "t_end_ms", "correct", "metrics", "errors"})
        self.assertIn("knee_angle_min", rep["metrics"])
        self.assertIn("knee_angle_max", rep["metrics"])


if __name__ == "__main__":
    unittest.main()
