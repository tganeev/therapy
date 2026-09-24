#!/usr/bin/env python3
"""Живая проверка movement-engine + запись реальных сессий как будущих фикстур.

Две команды:

  record   Камера (или --from-video) → MediaPipe Pose Landmarker →
           MovementEngine (эталонный алгоритм + exercises/*.json).
           Окно со скелетом, счётчиком, фазой и подсказкой; параллельно
           поток PoseFrame пишется в recordings/ в формате фикстур
           (без expected).

  promote  Дамп из recordings/ → golden-фикстура: добавляются ожидания
           (--reps — сколько повторений было на самом деле; --pin —
           дополнительно зафиксировать метрики движка как регрессионный
           baseline), файл кладётся в fixtures/<упражнение>/9NN_*.json
           и сразу проверяется check_fixture. После этого его автоматически
           гоняют тесты (tests/test_reference_engine.py: fixtures/*/*.json)
           и кросс-платформенная сверка Kotlin/TypeScript.

Примеры:
    venv/bin/python tools/live_check.py record squat
    venv/bin/python tools/live_check.py record squat --view sagittal
    venv/bin/python tools/live_check.py record squat --from-video session.mp4
    venv/bin/python tools/live_check.py promote recordings/squat_20260916_1530.json --reps 5

Дамп — полноценная фикстура без expected, его можно смотреть и до promote:
    venv/bin/python tools/reference_engine.py --events recordings/squat_*.json
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path

import reference_engine as ref

ROOT = Path(__file__).resolve().parent.parent

GREEN = (0, 255, 0)
WHITE = (255, 255, 255)
YELLOW = (0, 255, 255)
RED = (0, 0, 255)


def _load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


# --------------------------------------------------------------------------
# record: живая сессия
# --------------------------------------------------------------------------


def cmd_record(args: argparse.Namespace) -> int:
    import cv2  # импортируем здесь, чтобы promote работал без opencv/mediapipe
    import mediapipe as mp
    from mediapipe.tasks.python import vision
    from mediapipe.tasks.python.core.base_options import BaseOptions

    exercise_path = ROOT / "exercises" / f"{args.exercise}.json"
    if not exercise_path.exists():
        raise SystemExit(f"нет конфига упражнения: {exercise_path}")
    exercise = _load_json(exercise_path)
    pipeline = _load_json(ROOT / "configs" / "pipeline.json")
    view = args.view or exercise.get("view", {}).get("recommended")
    index_by_name = exercise["landmarks"]

    model = Path(args.model)
    if not model.exists():
        model = ROOT / args.model
    if not model.exists():
        raise SystemExit(
            f"модель не найдена: {args.model} (.task-файлы не хранятся в git)")

    if args.from_video:
        cap = cv2.VideoCapture(str(Path(args.from_video)))
        if not cap.isOpened():
            raise SystemExit(f"не удалось открыть видео: {args.from_video}")
        source = {"kind": "video", "path": str(args.from_video)}
        source_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    else:
        print(f"Открываю камеру #{args.camera}… (зависло — попробуйте другой --camera N)")
        cap = cv2.VideoCapture(args.camera)
        if not cap.isOpened():
            raise SystemExit(f"не удалось открыть камеру #{args.camera}")
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
        source = {"kind": "camera", "camera": args.camera}
        source_fps = None
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    landmarker = vision.PoseLandmarker.create_from_options(
        vision.PoseLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(model)),
            running_mode=vision.RunningMode.VIDEO,
            num_poses=1,
            min_pose_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        ))

    engine = ref.MovementEngine(
        exercise, pipeline, {"width": width, "height": height, "view": view})

    out_path = None
    if not args.no_record:
        out_path = (Path(args.out) if args.out else
                    ROOT / "recordings" /
                    f"{exercise['id']}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json")

    gui = not args.headless and bool(os.environ.get("DISPLAY"))
    print(f"Упражнение: {exercise['id']}  ракурс: {view}  {width}x{height}"
          + (f"  дамп -> {out_path}" if out_path else "  (без записи)")
          + ("" if gui else "  [headless: без окна]"))
    print("Выход: q / Esc")

    frames: list[dict] = []
    t0 = time.monotonic()
    prev_t = t0
    fps_ema = 0.0
    i = 0
    window = f"Live Check — {exercise['id']}  (q:quit)"
    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break  # конец видео либо камера перестала отдавать кадры

            frame = cv2.flip(frame, 1)  # зеркально, как в прототипе squat_count.py
            if args.from_video:
                t_ms = int(round(i * 1000.0 / source_fps))  # replay детерминирован
                fps_show = source_fps
            else:
                now = time.monotonic()
                fps_ema = 0.9 * fps_ema + 0.1 / max(now - prev_t, 1e-6)
                prev_t = now
                t_ms = int((now - t0) * 1000)
                fps_show = fps_ema

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            detected = landmarker.detect_for_video(
                mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb),
                timestamp_ms=t_ms)

            named = {}
            if detected.pose_landmarks:
                pose = detected.pose_landmarks[0]
                if gui:
                    vision.drawing_utils.draw_landmarks(
                        frame, pose,
                        vision.PoseLandmarksConnections.POSE_LANDMARKS,
                        landmark_drawing_spec=vision.drawing_utils.DrawingSpec(
                            color=GREEN, thickness=2, circle_radius=2),
                        connection_drawing_spec=vision.drawing_utils.DrawingSpec(
                            color=(224, 224, 224), thickness=2))
                named = {
                    name: [round(pose[idx].x, 5), round(pose[idx].y, 5),
                           round(pose[idx].z, 5), round(pose[idx].visibility, 5)]
                    for name, idx in index_by_name.items()
                }

            out = engine.process_frame({"t_ms": t_ms, "landmarks": named})
            frames.append({"t_ms": t_ms, "landmarks": named})

            if gui:
                done = [e for e in engine.events if e["type"] == "rep_completed"]
                correct = sum(1 for e in done if e["correct"])
                features = ", ".join(
                    f"{k}={v:.0f}" for k, v in out["features"].items()
                    if v is not None)
                rec = f"REC -> {out_path.name}" if out_path else "no record"
                cv2.putText(frame, f"Reps: {out['rep_count']} (correct {correct})",
                            (15, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.2, GREEN, 3)
                cv2.putText(frame, f"state: {out['state']}",
                            (15, 75), cv2.FONT_HERSHEY_SIMPLEX, 0.7, WHITE, 2)
                if features:
                    cv2.putText(frame, features, (15, 105),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.7, WHITE, 2)
                cv2.putText(frame, f"prompt: {out['prompt'] or '-'}",
                            (15, 135), cv2.FONT_HERSHEY_SIMPLEX, 0.7, YELLOW, 2)
                cv2.putText(frame, f"{fps_show:5.1f} FPS  {rec}",
                            (15, height - 15), cv2.FONT_HERSHEY_SIMPLEX,
                            0.7, RED if out_path else WHITE, 2)
                cv2.imshow(window, frame)
                if cv2.waitKey(1) & 0xFF in (ord("q"), 27):
                    break
            i += 1
    except KeyboardInterrupt:
        print("\nПрервано — сохраняем что успели.")
    finally:
        cap.release()
        if gui:
            cv2.destroyAllWindows()
        landmarker.close()

    if out_path:
        duration_s = ((frames[-1]["t_ms"] - frames[0]["t_ms"]) / 1000.0
                      if len(frames) > 1 else 0.0)
        measured_fps = round((len(frames) - 1) / duration_s, 1) if duration_s > 0 else 0
        doc = {
            "format_version": 1,
            "exercise": exercise["id"],
            "view": view,
            "width": width,
            "height": height,
            "fps": round(source_fps, 1) if source_fps else measured_fps,
            "generated_by": "tools/live_check.py",
            "params": {"source": source,
                       "recorded_at": datetime.now().isoformat(timespec="seconds")},
            "frames": frames,
        }
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")

    print(json.dumps(engine.summary(), ensure_ascii=False, indent=2))
    if out_path:
        print(f"Дамп: {out_path}")
        print("Повысить до golden-фикстуры (N — сколько повторений сделали на самом деле):")
        print(f"  venv/bin/python tools/live_check.py promote {out_path} --reps N")
    return 0


# --------------------------------------------------------------------------
# promote: дамп -> golden-фикстура
# --------------------------------------------------------------------------


def _next_real_fixture_path(exercise_id: str, reps: int) -> Path:
    """fixtures/<id>/9NN_real_*.json; диапазон 9xx зарезервирован под реальные сессии."""
    directory = ROOT / "fixtures" / exercise_id
    numbers = [int(p.name[:3]) for p in directory.glob("*.json")
               if p.name[:3].isdigit()]
    n = max([x for x in numbers if x >= 900], default=899) + 1
    stamp = datetime.now().strftime("%Y%m%d_%H%M")
    return directory / f"{n:03d}_real_{reps}reps_{stamp}.json"


def cmd_promote(args: argparse.Namespace) -> int:
    dump_path = Path(args.dump)
    if not dump_path.exists():
        raise SystemExit(f"нет файла: {dump_path}")
    dump = _load_json(dump_path)
    if not dump.get("frames"):
        raise SystemExit(f"в дампе нет кадров: {dump_path}")
    if "exercise" not in dump:
        raise SystemExit("в дампе нет поля exercise — файл записан не live_check?")

    exercise = _load_json(ROOT / "exercises" / f"{dump['exercise']}.json")
    pipeline = _load_json(ROOT / "configs" / "pipeline.json")

    expected: dict = {"rep_count": args.reps}
    if args.correct is not None:
        flags = [bool(int(x)) for x in args.correct.replace(" ", "").split(",")]
        if len(flags) != args.reps:
            raise SystemExit(
                f"--correct: значений {len(flags)}, а --reps {args.reps}")
        expected["reps_correct"] = flags
    if args.metrics:
        expected["metrics"] = {}
        for item in args.metrics:
            key, sep, raw = item.partition("=")
            if not sep:
                raise SystemExit(f"--metrics ожидает KEY=V1,V2: {item}")
            expected["metrics"][key] = [float(v) for v in raw.split(",")]
    if args.metrics_tolerance is not None:
        expected["metrics_tolerance"] = args.metrics_tolerance

    expected_source = "human"
    if args.pin:
        # регрессионный якорь: метрики и потери трекинга берутся из прогона
        # движка на этой записи и фиксируются как baseline
        summary = ref.run_fixture(exercise, pipeline, dump).summary()
        expected["tracking_lost_count"] = summary["tracking_lost_count"]
        metrics = expected.setdefault("metrics", {})
        for key, values in summary["rom"].items():
            metrics.setdefault(key, values)
        expected_source = "human+engine_pin"

    fixture = dict(dump)
    fixture["expected"] = expected
    params = {**dump.get("params", {}), "expected_source": expected_source}
    if args.note:
        params["note"] = args.note
    fixture["params"] = params

    problems = ref.check_fixture(exercise, pipeline, fixture)
    if problems:
        print("Ожидания не сошлись с прогоном движка:")
        for problem in problems:
            print(f"       {problem}")
        raise SystemExit("Фикстура НЕ сохранена (дамп остался в recordings/).")

    target = _next_real_fixture_path(dump["exercise"], args.reps)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(fixture, ensure_ascii=False), encoding="utf-8")
    print(f"[PASS] {target}")
    print("Файл лежит в fixtures/ — его автоматически проверяют тесты")
    print("и кросс-платформенная сверка (docs/algo-spec.md, раздел 10):")
    print("  venv/bin/python -m unittest discover -s tests")
    return 0


# --------------------------------------------------------------------------


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    rec = sub.add_parser(
        "record", help="живая сессия: камера/видео -> движок -> окно + дамп")
    rec.add_argument("exercise",
                     help="id упражнения: squat | knee_flexion | shoulder_abduction")
    rec.add_argument("--camera", type=int, default=0, help="индекс камеры (0)")
    rec.add_argument("--from-video", metavar="PATH",
                     help="прогнать видеофайл через тот же путь "
                          "(replay; таймстемы детерминированы по FPS файла)")
    rec.add_argument("--view",
                     help="ракурс съёмки; по умолчанию recommended из конфига")
    rec.add_argument("--model", default="pose_landmarker_heavy.task")
    rec.add_argument("--out", metavar="PATH",
                     help="куда писать дамп (по умолчанию recordings/<id>_<время>.json)")
    rec.add_argument("--no-record", action="store_true",
                     help="только живой просмотр, без записи дампа")
    rec.add_argument("--headless", action="store_true",
                     help="не показывать окно (replay на сервере/без дисплея)")
    rec.set_defaults(func=cmd_record)

    pro = sub.add_parser("promote", help="дамп -> golden-фикстура в fixtures/<упражнение>/")
    pro.add_argument("dump", help="файл дампа из recordings/")
    pro.add_argument("--reps", type=int, required=True,
                     help="сколько повторений было на самом деле (разметка человека)")
    pro.add_argument("--correct", metavar="1,1,0",
                     help="корректность каждого повтора через запятую")
    pro.add_argument("--metrics", action="append", metavar="KEY=V1,V2",
                     help="ожидание метрики по репам; можно повторять")
    pro.add_argument("--metrics-tolerance", type=float,
                     help="допуск для --metrics (по умолчанию 3.0)")
    pro.add_argument("--pin", action="store_true",
                     help="дополнительно зафиксировать метрики движка "
                          "на этой записи как регрессионный baseline")
    pro.add_argument("--note",
                     help="заметка в params (например: почему ожидание отличается "
                          "от числа реально сделанных повторений)")
    pro.set_defaults(func=cmd_promote)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
