"""Лайвстрим с MediaPipe Pose Landmarker.

Что делает:
  - открывает камеру и гоняет pose_landmarker_heavy.task в режиме VIDEO;
  - рисует скелет (33 точки) поверх видео;
  - «ловит детекции»: пишет в detections.jsonl события
    pose_acquired / pose_lost / hand_raised / hand_lowered / waving
    и сохраняет кадр-снапшот в snapshots/ в момент махания.

Управление: q или Esc — выход, s — сохранить снапшот вручную.

Запуск:  venv/bin/python main.py
"""

import json
import time
from datetime import datetime
from pathlib import Path

import cv2
import mediapipe as mp
from mediapipe.tasks.python import vision
from mediapipe.tasks.python.core.base_options import BaseOptions

MODEL_PATH = "pose_landmarker_heavy.task"
LOG_PATH = Path("detections.jsonl")
SNAPSHOT_DIR = Path("snapshots")

CAMERA_INDEX = 0

# Пороги для «поймать детекцию» (координаты нормированы в [0, 1], y растёт вниз)
MIN_VISIBILITY = 0.6        # ниже — считаем точку ненадёжной
RAISE_MARGIN = 0.03         # запястье должно быть выше носа хотя бы на столько
WAVE_MIN_AMPLITUDE = 0.02   # минимальный размах по x, чтобы засчитать полудвижение
WAVE_FLIPS = 4              # смен направления внутри окна -> «махает»
WAVE_WINDOW_SEC = 2.0
EVENT_COOLDOWN_SEC = 1.0    # не спамить одним и тем же событием

TEXT_COLOR = (0, 255, 0)


class HandWatcher:
    """Следит за одной рукой: поднята ли она и не машет ли она.

    Логика намеренно простая, чтобы её было легко менять:
      рука «поднята», когда запястье заметно выше носа;
      «махание» — запястье поднято и его x несколько раз сменил направление
      за последние WAVE_WINDOW_SEC секунд.
    """

    def __init__(self, side: str):
        self.side = side
        self.raised = False
        self.last_x = None          # предыдущий x запястья
        self.last_dir = 0           # текущее направление движения: -1/0/+1
        self.flips = []             # моменты времени смен направления
        self.last_event_t = 0.0

    def update(self, wrist, nose, now: float) -> list[tuple[str, str]]:
        """Обновляет состояние по точкам кадра, возвращает события [(name, details)]."""
        events = []

        visible = wrist.visibility > MIN_VISIBILITY and nose.visibility > MIN_VISIBILITY
        raised = visible and (wrist.y < nose.y - RAISE_MARGIN)

        if raised and not self.raised:
            events.append(("hand_raised", self.side))
        elif not raised and self.raised:
            events.append(("hand_lowered", self.side))
        self.raised = raised

        if raised:
            # считаем смены направления движения запястья по горизонтали
            if self.last_x is not None and abs(wrist.x - self.last_x) > WAVE_MIN_AMPLITUDE:
                direction = 1 if wrist.x > self.last_x else -1
                if direction != self.last_dir and self.last_dir != 0:
                    self.flips.append(now)
                self.last_dir = direction
            self.last_x = wrist.x

            self.flips = [t for t in self.flips if now - t <= WAVE_WINDOW_SEC]
            if (len(self.flips) >= WAVE_FLIPS
                    and now - self.last_event_t > EVENT_COOLDOWN_SEC):
                events.append(("waving", self.side))
                self.flips.clear()
                self.last_event_t = now
        else:
            self.last_x = None
            self.last_dir = 0
            self.flips.clear()

        return events


def log_event(event: str, details: str, frame: cv2.Mat | None = None) -> None:
    """Пишет событие в консоль и detections.jsonl, при кадре — сохраняет снапшот."""
    ts = datetime.now().isoformat(timespec="milliseconds")
    record = {"time": ts, "event": event, "details": details}
    print(f"[{ts}] {event}: {details}")
    with LOG_PATH.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")
    if frame is not None:
        SNAPSHOT_DIR.mkdir(exist_ok=True)
        name = f"{event}_{datetime.now().strftime('%H%M%S_%f')}.jpg"
        cv2.imwrite(str(SNAPSHOT_DIR / name), frame)
        print(f"    snapshot -> snapshots/{name}")


def draw_landmarks(frame: cv2.Mat, landmarks) -> None:
    """Рисует скелет прямо на BGR-кадре."""
    vision.drawing_utils.draw_landmarks(
        frame,
        landmarks,
        vision.PoseLandmarksConnections.POSE_LANDMARKS,
        landmark_drawing_spec=vision.drawing_styles.get_default_pose_landmarks_style(),
        connection_drawing_spec=vision.drawing_utils.DrawingSpec(
            color=(224, 224, 224), thickness=2),
    )


def main() -> None:
    options = vision.PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=MODEL_PATH),
        running_mode=vision.RunningMode.VIDEO,
        num_poses=1,
        min_pose_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    )
    landmarker = vision.PoseLandmarker.create_from_options(options)
    cap = cv2.VideoCapture(CAMERA_INDEX)
    if not cap.isOpened():
        raise RuntimeError(f"не удалось открыть камеру #{CAMERA_INDEX}")
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)

    lm = vision.PoseLandmark
    watchers = {
        "left": HandWatcher("left"),
        "right": HandWatcher("right"),
    }
    have_pose = False
    t0 = time.monotonic()
    prev_frame_t = t0
    fps = 0.0

    print("Стрим запущен. Помашите рукой. Выход: q / Esc, снапшот: s")
    while True:
        ok, frame = cap.read()
        if not ok:
            raise RuntimeError("камера перестала отдавать кадры")

        now = time.monotonic()
        fps = 0.9 * fps + 0.1 * (1.0 / max(now - prev_frame_t, 1e-6))
        prev_frame_t = now

        # MediaPipe ждёт RGB; у OpenCV кадры BGR
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        result = landmarker.detect_for_video(
            mp_image, timestamp_ms=int((now - t0) * 1000))

        status = "no pose"
        if result.pose_landmarks:
            pose = result.pose_landmarks[0]
            draw_landmarks(frame, pose)
            status = "tracking"

            if not have_pose:
                log_event("pose_acquired", "человек в кадре")
                have_pose = True

            nose = pose[lm.NOSE]
            for key, watcher in watchers.items():
                wrist = pose[getattr(lm, f"{key.upper()}_WRIST")]
                for event, details in watcher.update(wrist, nose, now):
                    # снапшот оставляем только на «махании» — самом интересном
                    snapshot = frame if event == "waving" else None
                    log_event(event, details, snapshot)
                    if event == "waving":
                        status = f"WAVING ({details})"
                    elif event == "hand_raised":
                        status = f"HAND UP ({details})"
        elif have_pose:
            log_event("pose_lost", "человек ушёл из кадра")
            have_pose = False

        cv2.putText(frame, f"{fps:5.1f} FPS  |  {status}", (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, TEXT_COLOR, 2)
        cv2.imshow("MediaPipe Pose — q:quit  s:snapshot", frame)

        key = cv2.waitKey(1) & 0xFF
        if key in (ord("q"), 27):
            break
        if key == ord("s"):
            log_event("manual_snapshot", "по клавише s", frame)

    cap.release()
    cv2.destroyAllWindows()
    landmarker.close()  # явное закрытие, чтобы не ловить баг медиапайпа в __del__
    print(f"Готово. Лог событий: {LOG_PATH}")


if __name__ == "__main__":
    main()
