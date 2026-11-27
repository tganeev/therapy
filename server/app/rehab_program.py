"""Константы программы реабилитации после инсульта."""

STROKE_PROGRAM_ID = "stroke-rehabilitation-120"
STROKE_PROGRAM_TITLE = "Реабилитация после инсульта"
STROKE_PROGRAM_DESCRIPTION = (
    "120-дневная программа восстановления мелкой моторики рук. "
    "Каждый день включает утренний, дневной и вечерний комплексы упражнений."
)

SLOTS = (
    ("morning", "08:00:00", "Утренний"),
    ("day", "13:00:00", "Дневной"),
    ("evening", "19:00:00", "Вечерний"),
)

EXERCISES = (
    ("ex1", "Сжатие кулака"),
    ("ex2", "Веер"),
    ("ex3", "Когти"),
    ("ex4", "Подушечки"),
    ("ex5", "Стена"),
    ("ex6", "Пианино"),
    ("ex7", "Замер давления и пульса"),
)

MEASUREMENT_EXERCISE_ID = "ex7"
EXERCISE_IDS = tuple(exercise_id for exercise_id, _ in EXERCISES)

DIFFICULTIES = ("EASY", "MEDIUM", "HARD")

THRESHOLD_FIELDS = (
    "gesture_stable_ms",
    "extension_ratio",
    "fan_open_ratio",
    "fan_close_ratio",
    "claw_fist_ratio",
    "claw_straight_ratio",
    "thumb_touch_distance",
    "piano_touch_distance",
    "wall_stable_frames",
    "wall_lift_delta",
    "wall_thumb_delta",
    "wall_release_delta",
    "wall_thumb_release_delta",
    "wall_down_delta",
)

DEFAULT_THRESHOLDS = {
    "gesture_stable_ms": 300,
    "extension_ratio": 1.20,
    "fan_open_ratio": 1.70,
    "fan_close_ratio": 1.52,
    "claw_fist_ratio": 0.90,
    "claw_straight_ratio": 1.80,
    "thumb_touch_distance": 0.05,
    "piano_touch_distance": 0.025,
    "wall_stable_frames": 6,
    "wall_lift_delta": 0.04,
    "wall_thumb_delta": 0.10,
    "wall_release_delta": 0.02,
    "wall_thumb_release_delta": 0.05,
    "wall_down_delta": 0.05,
}

EASY_THRESHOLDS = {
    "gesture_stable_ms": 180,
    "extension_ratio": 1.10,
    "fan_open_ratio": 1.55,
    "fan_close_ratio": 1.62,
    "claw_fist_ratio": 1.00,
    "claw_straight_ratio": 1.60,
    "thumb_touch_distance": 0.07,
    "piano_touch_distance": 0.035,
    "wall_stable_frames": 4,
    "wall_lift_delta": 0.03,
    "wall_thumb_delta": 0.075,
    "wall_release_delta": 0.015,
    "wall_thumb_release_delta": 0.035,
    "wall_down_delta": 0.07,
}

HARD_THRESHOLDS = {
    "gesture_stable_ms": 450,
    "extension_ratio": 1.35,
    "fan_open_ratio": 1.85,
    "fan_close_ratio": 1.42,
    "claw_fist_ratio": 0.80,
    "claw_straight_ratio": 2.00,
    "thumb_touch_distance": 0.035,
    "piano_touch_distance": 0.018,
    "wall_stable_frames": 9,
    "wall_lift_delta": 0.055,
    "wall_thumb_delta": 0.13,
    "wall_release_delta": 0.03,
    "wall_thumb_release_delta": 0.065,
    "wall_down_delta": 0.035,
}

THRESHOLDS_BY_DIFFICULTY = {
    "EASY": EASY_THRESHOLDS,
    "MEDIUM": DEFAULT_THRESHOLDS,
    "HARD": HARD_THRESHOLDS,
}


def thresholds_for(difficulty: str) -> dict[str, int | float]:
    return dict(THRESHOLDS_BY_DIFFICULTY.get(difficulty, DEFAULT_THRESHOLDS))


def default_settings() -> dict:
    exercises = []
    for exercise_id, name in EXERCISES:
        is_measurement = exercise_id == MEASUREMENT_EXERCISE_ID
        exercises.append(
            {
                "exercise_id": exercise_id,
                "name": name,
                "sets": 1 if is_measurement else 2,
                "reps": 1 if is_measurement else 5,
                "rest_seconds": 0 if is_measurement else 10,
                "difficulty": "MEDIUM",
                "use_custom_thresholds": False,
                "custom_thresholds": thresholds_for("MEDIUM"),
            }
        )

    def complex_exercises() -> list[dict]:
        return [dict(item, custom_thresholds=dict(item["custom_thresholds"])) for item in exercises]

    return {
        "duration_days": 120,
        "exercises": exercises,
        "complexes": {
            key: {"enabled": True, "exercises": complex_exercises()} for key, _, _ in SLOTS
        },
    }
