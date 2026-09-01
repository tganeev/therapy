#!/usr/bin/env python3
"""Счётчик приседаний и подъёмов колена на MediaPipe Pose Landmarker (Tasks API).

Приседание: колено согнулось до угла < DOWN_ANGLE, затем тело
вернулось в стойку (угол > UP_ANGLE). Углы считаются в колене
по трём точкам: бедро — колено — голеностоп.

Подъём колена: колено поднялось до уровня бедра (разница их
y-координат < RAISED_DIFF), затем опустилось (разница > LOWERED_DIFF).

Запуск:  venv/bin/python squat_count.py
Выход:   q или Esc
"""

import time

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import vision
from mediapipe.tasks.python.core.base_options import BaseOptions

MODEL_PATH = "pose_landmarker_heavy.task"
CAMERA_INDEX = 0

DOWN_ANGLE = 90   # колено согнуто сильнее этого -> «низ» приседания
UP_ANGLE = 160    # колено почти прямое -> «стойка»

# пороги подъёма колена: разница нормированных y-координат колена и бедра
RAISED_DIFF = 0.05   # колено у бедра или выше -> «поднято»
LOWERED_DIFF = 0.20  # колено на 20% высоты кадра ниже бедра -> «опущено»
MIN_VISIBILITY = 0.5  # ниже — точке не верим (рука/нога скрыты или их нет)


def calculate_angle(a, b, c) -> float:
    """Угол в точке b (в градусах) между отрезками b-a и b-c."""
    ba, bc = np.array(a) - np.array(b), np.array(c) - np.array(b)
    cosine = np.dot(ba, bc) / (np.linalg.norm(ba) * np.linalg.norm(bc))
    return np.degrees(np.arccos(np.clip(cosine, -1.0, 1.0)))


def update_squat_count(knee_angle: float, state: str,
                       count: int) -> tuple[str, int]:
    """Один шаг счётчика приседаний; возвращает (state, count).

    state: 'up' — стойка, 'down' — низ приседания.
    Гистерезис: два разных порога, чтобы счётчик не дребезжал.
    """
    if state == "up" and knee_angle < DOWN_ANGLE:
        return "down", count
    if state == "down" and knee_angle > UP_ANGLE:
        return "up", count + 1
    return state, count


def update_knee_raise_count(knee_y: float, hip_y: float, state: str,
                            count: int) -> tuple[str, int]:
    """Один шаг счётчика подъёмов колена до уровня бедра; возвращает (state, count).

    diff = knee_y - hip_y (нормированные y растут вниз): стоя колено
    заметно ниже бедра, при подъёме до уровня бедра diff стремится к 0.
    state: 'lowered' — колено опущено, 'raised' — поднято.
    """
    diff = knee_y - hip_y
    if state == "lowered" and diff < RAISED_DIFF:
        return "raised", count
    if state == "raised" and diff > LOWERED_DIFF:
        return "lowered", count + 1
    return state, count


def main() -> None:
    landmarker = vision.PoseLandmarker.create_from_options(
        vision.PoseLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=MODEL_PATH),
            running_mode=vision.RunningMode.VIDEO,
        ))

    cap = cv2.VideoCapture(CAMERA_INDEX)
    if not cap.isOpened():
        raise RuntimeError(f"не удалось открыть камеру #{CAMERA_INDEX}")

    lm = vision.PoseLandmark
    squat_state, squat_count = "up", 0
    raise_state, raise_count = "lowered", 0
    t0 = time.monotonic()

    print("Стрим запущен. Приседайте, поднимайте колено. Выход: q / Esc")
    while True:
        ok, frame = cap.read()
        if not ok:
            raise RuntimeError("камера перестала отдавать кадры")
        frame = cv2.flip(frame, 1)  # зеркально, как в зеркале

        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        result = landmarker.detect_for_video(
            mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb),
            timestamp_ms=int((time.monotonic() - t0) * 1000))

        status = "no pose"
        if result.pose_landmarks:
            pose = result.pose_landmarks[0]
            vision.drawing_utils.draw_landmarks(
                frame, pose,
                vision.PoseLandmarksConnections.POSE_LANDMARKS,
                landmark_drawing_spec=vision.drawing_utils.DrawingSpec(
                    color=(255, 0, 0), thickness=2, circle_radius=2),
                connection_drawing_spec=vision.drawing_utils.DrawingSpec(
                    color=(0, 255, 0), thickness=2))

            hip, knee, ankle = (pose[lm.RIGHT_HIP], pose[lm.RIGHT_KNEE],
                                pose[lm.RIGHT_ANKLE])

            # углы в нормированных координатах искажаются, если кадр не
            # квадратный — переводим в пиксели
            if min(hip.visibility, knee.visibility, ankle.visibility) >= MIN_VISIBILITY:
                h, w = frame.shape[:2]
                knee_angle = calculate_angle(
                    (hip.x * w, hip.y * h),
                    (knee.x * w, knee.y * h),
                    (ankle.x * w, ankle.y * h))

                squat_state, squat_count = update_squat_count(
                    knee_angle, squat_state, squat_count)
                raise_state, raise_count = update_knee_raise_count(
                    knee.y, hip.y, raise_state, raise_count)

                status = f"knee {int(knee_angle)}  [{squat_state}/{raise_state}]"
            else:
                status = "leg not visible"

            cv2.putText(frame, f"Squats: {squat_count}", (30, 50),
                        cv2.FONT_HERSHEY_SIMPLEX, 1.5, (0, 255, 0), 3)
            cv2.putText(frame, f"Knee raises: {raise_count}", (30, 100),
                        cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 255, 0), 2)
        cv2.putText(frame, status, (30, 150),
                    cv2.FONT_HERSHEY_SIMPLEX, 1.0, (255, 255, 255), 2)

        cv2.imshow("Squat Counter — q:quit", frame)
        if cv2.waitKey(1) & 0xFF in (ord("q"), 27):
            break

    cap.release()
    cv2.destroyAllWindows()
    landmarker.close()
    print(f"Готово. Приседаний: {squat_count}, подъёмов колена: {raise_count}")


if __name__ == "__main__":
    main()
