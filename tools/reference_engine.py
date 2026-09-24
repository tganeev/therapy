#!/usr/bin/env python3
"""Эталонная реализация movement-engine «Виртуального инструктора ЛФК».

Единственный источник истины по поведению — docs/algo-spec.md; параметры —
exercises/*.json и configs/pipeline.json. Реализации на Kotlin (Android) и
TypeScript (React PWA) обязаны выдавать те же события на тех же входах
(допуски — docs/algo-spec.md, раздел 10).

Использование:
    python tools/reference_engine.py --check fixtures/squat/001_perfect_3reps.json ...
    python tools/reference_engine.py --events exercises/squat.json fixtures/squat/001_perfect_3reps.json
Только stdlib, Python 3.9+.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

# --------------------------------------------------------------------------
# One Euro Filter (Casiez et al.), docs/algo-spec.md §3
# --------------------------------------------------------------------------


class OneEuroScalar:
    """Фильтр одного скаляра; dt — из timestamp'ов, в секундах."""

    def __init__(self, min_cutoff_hz: float, beta: float, d_cutoff_hz: float):
        self.min_cutoff = min_cutoff_hz
        self.beta = beta
        self.d_cutoff = d_cutoff_hz
        self.reset()

    def reset(self) -> None:
        self.x_prev = None
        self.dx_prev = 0.0
        self.t_prev = None

    @staticmethod
    def _alpha(cutoff_hz: float, dt: float) -> float:
        tau = 1.0 / (2.0 * math.pi * cutoff_hz)
        return 1.0 / (1.0 + tau / dt)

    def filter(self, t_s: float, x: float) -> float:
        if self.x_prev is None:
            self.x_prev, self.t_prev, self.dx_prev = x, t_s, 0.0
            return x
        dt = max(t_s - self.t_prev, 1e-3)
        dx = (x - self.x_prev) / dt
        a_d = self._alpha(self.d_cutoff, dt)
        dx_hat = a_d * dx + (1.0 - a_d) * self.dx_prev
        cutoff = self.min_cutoff + self.beta * abs(dx_hat)
        a = self._alpha(cutoff, dt)
        x_hat = a * x + (1.0 - a) * self.x_prev
        self.x_prev, self.dx_prev, self.t_prev = x_hat, dx_hat, t_s
        return x_hat


class PoseFilter:
    """Фильтрует x и y каждой точки независимо; z и visibility — нет."""

    def __init__(self, params: dict):
        self.params = params
        self._filters: dict[str, tuple[OneEuroScalar, OneEuroScalar]] = {}

    def _pair(self, name: str):
        if name not in self._filters:
            p = self.params
            self._filters[name] = (
                OneEuroScalar(p["min_cutoff_hz"], p["beta"], p["derivative_cutoff_hz"]),
                OneEuroScalar(p["min_cutoff_hz"], p["beta"], p["derivative_cutoff_hz"]),
            )
        return self._filters[name]

    def apply(self, name: str, t_s: float, x: float, y: float) -> tuple[float, float]:
        fx, fy = self._pair(name)
        return fx.filter(t_s, x), fy.filter(t_s, y)

    def reset(self) -> None:
        self._filters.clear()


# --------------------------------------------------------------------------
# Геометрия, docs/algo-spec.md §2 (углы — в пиксельных координатах)
# --------------------------------------------------------------------------


def angle_deg(ax, ay, bx, by, cx, cy) -> float:
    bax, bay = ax - bx, ay - by
    bcx, bcy = cx - bx, cy - by
    cos = (bax * bcx + bay * bcy) / (
        math.hypot(bax, bay) * math.hypot(bcx, bcy))
    return math.degrees(math.acos(max(-1.0, min(1.0, cos))))


def tilt_from_vertical_deg(p1, p2) -> float:
    dx, dy = abs(p2[0] - p1[0]), abs(p2[1] - p1[1])
    return math.degrees(math.atan2(dx, dy))


def point_line_offset(point, a, b) -> float:
    """Горизонтальное отклонение point от прямой a-b, нормированное на
    dist(point, a). Горизонтальная проекция t считается по y."""
    if abs(b[1] - a[1]) < 1e-6:
        return 0.0
    t = (point[1] - a[1]) / (b[1] - a[1])
    line_x = a[0] + t * (b[0] - a[0])
    dist = math.hypot(point[0] - a[0], point[1] - a[1])
    if dist < 1e-6:
        return 0.0
    return (point[0] - line_x) / dist


# --------------------------------------------------------------------------
# Движок
# --------------------------------------------------------------------------


def _cmp(value: float, op: str, threshold: float) -> bool:
    return {
        "<": value < threshold,
        "<=": value <= threshold,
        ">": value > threshold,
        ">=": value >= threshold,
    }[op]


class MovementEngine:
    """Порядок обработки кадра фиксирован (критично для сверки платформ):

    1) качество трекинга (события lost/recovered, сбросы);
    2) фильтрация x/y;
    3) вычисление признаков;
    4) обновление агрегатов активного репа;
    5) шаг FSM (переходы, затем таймауты);
    6) правила техники.
    """

    def __init__(self, exercise: dict, pipeline: dict, session: dict):
        self.cfg = exercise
        self.filter_cfg = pipeline["filter"]
        self.width = float(session["width"])
        self.height = float(session["height"])
        self.view = session.get("view", exercise.get("view", {}).get("recommended"))

        self.pose_filter = PoseFilter(self.filter_cfg)
        tracking = exercise["tracking"]
        self.required_points = tracking["required_points"]
        self.min_visibility = tracking["min_visibility"]
        self.lost_after_ms = tracking["lost_after_ms"]
        self.recover_after_ms = tracking["recover_after_ms"]

        self.fsm_cfg = exercise["fsm"]
        self.state = self.fsm_cfg["initial"]
        self.state_entered_ms: float | None = None
        self._for_frames = [0] * len(self.fsm_cfg["transitions"])

        self.rep_active = False
        self.rep_t0_ms = 0.0
        self.rep_agg: dict[str, dict] = {}
        self.rep_count = 0

        self.rules_cfg = exercise.get("technique_rules", [])
        self._rule_since: dict[int, float | None] = {i: None for i in range(len(self.rules_cfg))}
        self._prompt_fired_ms: dict[str, float] = {}

        self.lost = False
        self._degraded_since_ms: float | None = None
        self._recover_since_ms: float | None = None
        self._lost_since_ms: float | None = None
        self._filters_reset_done = False

        self.events: list[dict] = []
        self.frames_total = 0
        self.frames_good = 0
        self.t_last_ms: float | None = None

    # ---------------- трекинг ----------------

    def _visibility_ok(self, lm: dict, name: str) -> bool:
        point = lm.get(name)
        return point is not None and point[3] >= self.min_visibility

    def _reset_fsm(self) -> None:
        self.state = self.fsm_cfg["initial"]
        self.state_entered_ms = None
        self.rep_active = False
        self.rep_agg = {}
        self._for_frames = [0] * len(self.fsm_cfg["transitions"])

    # ---------------- признаки ----------------

    def _pixel(self, lm: dict, name: str):
        """Отфильтрованная точка в пикселях или None, если невидима."""
        point = lm.get(name)
        if point is None or point[3] < self.min_visibility:
            return None
        return (point[0] * self.width, point[1] * self.height)

    def _resolve_point(self, lm: dict, raw: dict, name: str):
        if name in raw or name in lm:
            return self._pixel(lm, name)
        virtual = self.cfg.get("virtual_points", {}).get(name)
        if virtual and virtual["kind"] == "midpoint":
            a = self._resolve_point(lm, raw, virtual["of"][0])
            b = self._resolve_point(lm, raw, virtual["of"][1])
            if a is None or b is None:
                return None
            return ((a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0)
        return None

    def _compute_feature(self, feature: dict, lm: dict, raw: dict, cache: dict):
        if feature["id"] in cache:
            return cache[feature["id"]]
        kind = feature["kind"]
        value = None
        if kind == "angle":
            pts = [self._resolve_point(lm, raw, n) for n in feature["points"]]
            if all(p is not None for p in pts):
                (ax, ay), (bx, by), (cx, cy) = pts
                value = angle_deg(ax, ay, bx, by, cx, cy)
        elif kind == "tilt_from_vertical":
            p1 = self._resolve_point(lm, raw, feature["points"][0])
            p2 = self._resolve_point(lm, raw, feature["points"][1])
            if p1 is not None and p2 is not None:
                value = tilt_from_vertical_deg(p1, p2)
        elif kind == "point_line_offset":
            p = self._resolve_point(lm, raw, feature["point"])
            a = self._resolve_point(lm, raw, feature["line"][0])
            b = self._resolve_point(lm, raw, feature["line"][1])
            if p is not None and a is not None and b is not None:
                value = point_line_offset(p, a, b)
        elif kind == "mean_visible":
            values = [self._compute_feature_by_id(sub, lm, raw, cache)
                      for sub in feature["of"]]
            values = [v for v in values if v is not None]
            if values:
                value = sum(values) / len(values)
        else:
            raise ValueError(f"неизвестный kind признака: {kind}")
        cache[feature["id"]] = value
        return value

    def _compute_feature_by_id(self, feature_id: str, lm: dict, raw: dict, cache: dict):
        for feature in self.cfg["features"]:
            if feature["id"] == feature_id:
                return self._compute_feature(feature, lm, raw, cache)
        raise ValueError(f"признак не определён: {feature_id}")

    # ---------------- FSM ----------------

    def _condition_value(self, cond: dict, features: dict):
        value = features.get(cond["feature"])
        if value is None:
            return None
        return abs(value) if cond.get("abs") else value

    def _step_fsm(self, t_ms: float, features: dict) -> None:
        for idx, tr in enumerate(self.fsm_cfg["transitions"]):
            if tr["from"] != self.state:
                self._for_frames[idx] = 0
                continue
            value = self._condition_value(tr["when"], features)
            if value is None or not _cmp(value, tr["when"]["op"], tr["when"]["value"]):
                self._for_frames[idx] = 0
                continue
            self._for_frames[idx] += 1
            need = tr["when"].get("for_frames", 1)
            if self._for_frames[idx] >= need:
                self._transition(tr, t_ms, features)
                return

        for timeout in self.fsm_cfg.get("timeouts", []):
            if timeout["state"] == self.state and self.state_entered_ms is not None:
                if t_ms - self.state_entered_ms > timeout["max_ms"]:
                    self.events.append({
                        "type": "fsm_reset", "reason": "timeout",
                        "from_state": self.state, "t_ms": t_ms})
                    self.state = timeout["to"]
                    self.state_entered_ms = t_ms
                    self.rep_active = False
                    self._for_frames = [0] * len(self.fsm_cfg["transitions"])
                    return

    def _transition(self, tr: dict, t_ms: float, features: dict) -> None:
        self.state = tr["to"]
        self.state_entered_ms = t_ms
        self._for_frames = [0] * len(self.fsm_cfg["transitions"])
        for action in tr.get("actions", []):
            if action == "start_rep":
                self.rep_active = True
                self.rep_t0_ms = t_ms
                self.rep_agg = {}
            elif action == "complete_rep":
                self._complete_rep(t_ms)
            else:
                raise ValueError(f"неизвестное действие FSM: {action}")

    def _complete_rep(self, t_ms: float) -> None:
        self.rep_active = False
        self.rep_count += 1
        metrics = {}
        for feature_id, agg in self.rep_agg.items():
            metrics[f"{feature_id}_min"] = agg["min"]
            metrics[f"{feature_id}_max"] = agg["max"]

        correct, errors = True, []
        rep_quality = self.cfg.get("rep_quality")
        if rep_quality:
            cond = rep_quality["correct_when"]
            suffix = {"rep_min": "min", "rep_max": "max"}[cond["metric"]]
            key = f"{cond['feature']}_{suffix}"
            value = metrics.get(key)
            if value is None or not _cmp(value, cond["op"], cond["value"]):
                correct = False
                errors = [rep_quality["on_incorrect"]["prompt"]]

        self.events.append({
            "type": "rep_completed",
            "rep": self.rep_count,
            "t_start_ms": self.rep_t0_ms,
            "t_end_ms": t_ms,
            "correct": correct,
            "metrics": metrics,
            "errors": errors,
        })

    # ---------------- правила техники ----------------

    def _step_rules(self, t_ms: float, features: dict, lm: dict) -> None:
        for idx, rule in enumerate(self.rules_cfg):
            views = rule.get("views")
            if views and self.view not in views:
                continue
            ok_visibility = all(
                self._visibility_ok(lm, name)
                for name in rule.get("requires_points_visible", []))
            value = self._condition_value(rule["when"], features)
            cond_true = ok_visibility and value is not None and _cmp(
                value, rule["when"]["op"], rule["when"]["value"])

            if not cond_true:
                self._rule_since[idx] = None
                continue
            since = self._rule_since[idx]
            if since is None:
                self._rule_since[idx] = t_ms
                since = t_ms
            if t_ms - since < rule["when"].get("for_ms", 0):
                continue

            cooldown = rule["cooldown_ms"]
            last = self._prompt_fired_ms.get(rule["prompt"])
            if last is not None and t_ms - last < cooldown:
                continue  # ждём окончания cooldown, таймер не сбрасываем
            self._rule_since[idx] = None
            self._prompt_fired_ms[rule["prompt"]] = t_ms
            self.events.append({
                "type": "technique_event",
                "rule": rule["id"],
                "prompt_key": rule["prompt"],
                "severity": rule["severity"],
                "t_ms": t_ms,
            })

    # ---------------- главный шаг ----------------

    def process_frame(self, frame: dict) -> dict:
        t_ms = float(frame["t_ms"])
        lm_raw = frame.get("landmarks") or {}
        self.frames_total += 1
        self.t_last_ms = t_ms

        degraded = not all(
            self._visibility_ok(lm_raw, name) for name in self.required_points)

        result = {"t_ms": t_ms, "state": self.state, "rep_count": self.rep_count,
                  "features": {}, "prompt": None}

        # 1) качество трекинга
        if not self.lost:
            if degraded:
                if self._degraded_since_ms is None:
                    self._degraded_since_ms = t_ms
                if t_ms - self._degraded_since_ms >= self.lost_after_ms:
                    self.lost = True
                    self._lost_since_ms = t_ms
                    self._filters_reset_done = False
                    self._recover_since_ms = None
                    self.events.append({"type": "tracking_lost", "t_ms": t_ms})
                    self._reset_fsm()
            else:
                self._degraded_since_ms = None
        else:
            if not self._filters_reset_done and \
                    t_ms - self._lost_since_ms >= self.filter_cfg["reset_after_lost_ms"]:
                self.pose_filter.reset()
                self._filters_reset_done = True
            if not degraded:
                if self._recover_since_ms is None:
                    self._recover_since_ms = t_ms
                if t_ms - self._recover_since_ms >= self.recover_after_ms:
                    self.lost = False
                    self._degraded_since_ms = None
                    self._recover_since_ms = None
                    self.events.append({"type": "tracking_recovered", "t_ms": t_ms})
            else:
                self._recover_since_ms = None

        if self.lost:
            result["state"] = "NOT_TRACKING"
            result["prompt"] = "tracking_lost"
            return result

        self.frames_good += 1

        # 2) фильтрация x/y (z и visibility проходят как есть)
        t_s = t_ms / 1000.0
        lm_filtered: dict[str, tuple[float, float, float, float]] = {}
        for name in self.cfg["landmarks"]:
            point = lm_raw.get(name)
            if point is None or point[3] < self.min_visibility:
                continue
            x, y = self.pose_filter.apply(name, t_s, point[0], point[1])
            lm_filtered[name] = (x, y, point[2], point[3])

        # 3) признаки
        cache: dict[str, float | None] = {}
        for feature in self.cfg["features"]:
            result["features"][feature["id"]] = self._compute_feature(
                feature, lm_filtered, set(self.cfg["landmarks"]), cache)
        features = result["features"]

        # 4) агрегаты активного репа
        if self.rep_active:
            for feature_id, value in features.items():
                if value is None:
                    continue
                agg = self.rep_agg.setdefault(feature_id, {"min": value, "max": value})
                agg["min"] = min(agg["min"], value)
                agg["max"] = max(agg["max"], value)

        # 5) FSM
        self._step_fsm(t_ms, features)

        # 6) правила техники
        self._step_rules(t_ms, features, lm_filtered)

        # подсказка кадра: последняя technique_event этого кадра
        for event in reversed(self.events):
            if event["type"] == "technique_event" and event["t_ms"] == t_ms:
                result["prompt"] = event["prompt_key"]
                break
        for event in reversed(self.events):
            if event["type"] == "rep_completed" and event["t_end_ms"] == t_ms \
                    and event["errors"]:
                result["prompt"] = event["errors"][0]
                break
        return result

    # ---------------- итоги ----------------

    def summary(self) -> dict:
        reps = [e for e in self.events if e["type"] == "rep_completed"]
        correct = [e for e in reps if e["correct"]]
        technique_counts: dict[str, int] = {}
        for e in self.events:
            if e["type"] == "technique_event":
                technique_counts[e["prompt_key"]] = \
                    technique_counts.get(e["prompt_key"], 0) + 1
        rom = {}
        for e in reps:
            for key, value in e["metrics"].items():
                rom.setdefault(key, []).append(round(value, 1))
        return {
            "exercise_id": self.cfg["id"],
            "reps": len(reps),
            "correct_reps": len(correct),
            "correct_ratio": round(len(correct) / len(reps), 3) if reps else None,
            "rom": rom,
            "technique_counts": technique_counts,
            "tracking_lost_count": sum(
                1 for e in self.events if e["type"] == "tracking_lost"),
            "tracked_ratio": round(self.frames_good / self.frames_total, 3)
            if self.frames_total else None,
            "duration_ms": self.t_last_ms,
        }


# --------------------------------------------------------------------------
# Прогон фикстур и сверка с ожиданиями
# --------------------------------------------------------------------------


def run_fixture(exercise: dict, pipeline: dict, fixture: dict) -> MovementEngine:
    engine = MovementEngine(exercise, pipeline, fixture)
    for frame in fixture["frames"]:
        engine.process_frame(frame)
    return engine


def check_fixture(exercise: dict, pipeline: dict, fixture: dict) -> list[str]:
    """Возвращает список расхождений (пустой = PASS)."""
    problems = []
    engine = run_fixture(exercise, pipeline, fixture)
    expected = fixture.get("expected", {})
    summary = engine.summary()
    reps = [e for e in engine.events if e["type"] == "rep_completed"]

    if "rep_count" in expected and summary["reps"] != expected["rep_count"]:
        problems.append(f"rep_count: {summary['reps']} != {expected['rep_count']}")

    if "reps_correct" in expected:
        actual = [e["correct"] for e in reps]
        if actual != expected["reps_correct"]:
            problems.append(f"reps_correct: {actual} != {expected['reps_correct']}")

    if "tracking_lost_count" in expected and \
            summary["tracking_lost_count"] != expected["tracking_lost_count"]:
        problems.append(
            f"tracking_lost_count: {summary['tracking_lost_count']} "
            f"!= {expected['tracking_lost_count']}")

    for key, bounds in (expected.get("technique_events") or {}).items():
        actual = summary["technique_counts"].get(key, 0)
        if not (bounds[0] <= actual <= bounds[1]):
            problems.append(
                f"technique_events[{key}]: {actual} вне [{bounds[0]}, {bounds[1]}]")

    tolerance = expected.get("metrics_tolerance", 3.0)
    for key, values in (expected.get("metrics") or {}).items():
        actual_values = summary["rom"].get(key)
        if actual_values is None or len(actual_values) != len(values):
            problems.append(f"metrics[{key}]: нет значений или другое число")
            continue
        for i, (a, e) in enumerate(zip(actual_values, values)):
            if abs(a - e) > tolerance:
                problems.append(f"metrics[{key}][{i}]: {a} != {e} (±{tolerance})")
    return problems


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixtures", nargs="+", help="файлы фикстур .json")
    parser.add_argument("--exercise", default=None,
                        help="путь к конфигу; по умолчанию exercises/<id>.json "
                             "из поля fixture['exercise']")
    parser.add_argument("--pipeline", default="configs/pipeline.json")
    parser.add_argument("--events", action="store_true",
                        help="напечатать события вместо проверки")
    args = parser.parse_args(argv)

    pipeline = json.loads(Path(args.pipeline).read_text(encoding="utf-8"))
    exercise_cache: dict[str, dict] = {}

    def exercise_for(fixture: dict, source: Path) -> dict:
        if args.exercise:
            path = Path(args.exercise)
        else:
            path = Path("exercises") / f"{fixture['exercise']}.json"
        if str(path) not in exercise_cache:
            exercise_cache[str(path)] = json.loads(
                path.read_text(encoding="utf-8"))
        exercise = exercise_cache[str(path)]
        assert fixture["exercise"] == exercise["id"], \
            (f"{source}: фикстура для «{fixture['exercise']}», "
             f"а конфиг — «{exercise['id']}»")
        return exercise

    failed = 0
    for pattern in args.fixtures:
        paths = sorted(Path().glob(pattern)) if any(c in pattern for c in "*?[") \
            else [Path(pattern)]
        for path in paths:
            fixture = json.loads(path.read_text(encoding="utf-8"))
            exercise = exercise_for(fixture, path)
            if args.events:
                engine = run_fixture(exercise, pipeline, fixture)
                print(f"== {path}")
                print(json.dumps(engine.summary(), ensure_ascii=False, indent=2))
                for event in engine.events:
                    print(json.dumps(event, ensure_ascii=False))
                continue
            problems = check_fixture(exercise, pipeline, fixture)
            status = "PASS" if not problems else "FAIL"
            failed += bool(problems)
            print(f"[{status}] {path}")
            for problem in problems:
                print(f"       {problem}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
