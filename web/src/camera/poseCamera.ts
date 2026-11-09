/**
 * Камера + MediaPipe Pose Landmarker для веб-формы.
 *
 * Инференс идёт локально в браузере: кадры не покидают устройство.
 * Класс не зависит от React — форма создаёт его по ref на <video>/<canvas>.
 *
 * Цифровой зум/панорама применяются и к превью, и к кадру инференса, чтобы
 * скелет совпадал с картинкой. Зум не расширяет угол обзора камеры: он только
 * кадрирует уже полученный кадр.
 */

import type { NormalizedLandmark, PoseLandmarker } from '@mediapipe/tasks-vision';

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'loading'
  | 'running'
  | 'paused'
  | 'error';

export interface CameraFrame {
  /** Монотонный timestamp кадра, мс. */
  tMs: number;
  /** Размер кадра инференса (после цифрового зума). */
  width: number;
  height: number;
  /** 33 точки MediaPipe; пустой массив — поза не найдена. */
  landmarks: NormalizedLandmark[];
  /** Средняя яркость кадра, 0..255. */
  luma: number;
}

export interface CameraView {
  /** 1 — весь кадр камеры, больше — приближение. */
  zoom?: number;
  /** Сдвиг кадра по x/y, -1..1. */
  panX?: number;
  panY?: number;
}

export type CameraAspect = '16:9' | '4:3';

export interface PoseCameraCallbacks {
  onFrame?: (frame: CameraFrame) => void;
  onStatus?: (status: CameraStatus) => void;
  onError?: (message: string) => void;
}

const MODEL_PATH = `${import.meta.env.BASE_URL}models/pose_landmarker_full.task`;
const WASM_PATH = `${import.meta.env.BASE_URL}wasm`;
/** 18 fps: компромисс между плавностью и нагрузкой на CPU ноутбука. */
const MIN_FRAME_INTERVAL_MS = 1000 / 18;
const INFERENCE_WIDTH = 640;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.5;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function cameraErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return 'Доступ к камере запрещён. Разрешите камеру в настройках браузера и попробуйте снова.';
      case 'NotFoundError':
        return 'Камера не найдена. Подключите веб-камеру или выберите другое устройство.';
      case 'NotReadableError':
        return 'Камера занята другим приложением. Закройте его и повторите попытку.';
      default:
        return `Не удалось включить камеру: ${error.message}`;
    }
  }
  return 'Не удалось включить камеру. Проверьте разрешения браузера.';
}

function createCanvas(): HTMLCanvasElement {
  return document.createElement('canvas');
}

export class PoseCamera {
  private readonly video: HTMLVideoElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly callbacks: PoseCameraCallbacks;
  private readonly connections: Array<{ start: number; end: number }> = [];

  private inferenceCanvas: HTMLCanvasElement | null = null;
  private inferenceCtx: CanvasRenderingContext2D | null = null;
  private analysisCanvas: HTMLCanvasElement | null = null;
  private analysisCtx: CanvasRenderingContext2D | null = null;

  private stream: MediaStream | null = null;
  private landmarker: PoseLandmarker | null = null;
  private rafId: number | null = null;
  private status: CameraStatus = 'idle';
  private paused = false;
  private stopped = true;
  private mirrored = true;
  private zoom = 1;
  private aspect: CameraAspect = '16:9';
  private panX = 0;
  private panY = 0;
  private lastInferenceMs = 0;
  private lastTimestamp = -1;
  private lastLandmarks: NormalizedLandmark[] | null = null;
  private lastLumaAt = 0;
  private luma = 128;
  private fps = 0;
  private fpsFrames = 0;
  private fpsWindowStart = 0;

  constructor(
    video: HTMLVideoElement,
    canvas: HTMLCanvasElement,
    callbacks: PoseCameraCallbacks = {},
  ) {
    this.video = video;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.callbacks = callbacks;
  }

  get currentStatus(): CameraStatus {
    return this.status;
  }

  get currentFps(): number {
    return this.fps;
  }

  get currentZoom(): number {
    return this.zoom;
  }

  get currentAspect(): CameraAspect {
    return this.aspect;
  }

  setMirrored(value: boolean): void {
    this.mirrored = value;
  }

  /** Цифровой зум и панорама; применяются со следующего кадра. */
  setView(view: CameraView): void {
    if (view.zoom !== undefined) {
      this.zoom = clamp(view.zoom, MIN_ZOOM, MAX_ZOOM);
    }
    if (this.zoom <= MIN_ZOOM) {
      this.panX = 0;
      this.panY = 0;
      return;
    }
    if (view.panX !== undefined) this.panX = clamp(view.panX, -1, 1);
    if (view.panY !== undefined) this.panY = clamp(view.panY, -1, 1);
  }

  /** Смена соотношения сторон: 4:3 часто даёт больше вертикального обзора. */
  async setAspect(aspect: CameraAspect): Promise<void> {
    if (aspect === this.aspect) return;
    this.aspect = aspect;
    if (this.status !== 'running' && this.status !== 'paused') return;
    const wasPaused = this.paused;
    try {
      this.setStatus('loading');
      await this.openStream();
      if (this.stopped) return;
      this.lastTimestamp = -1;
      this.setStatus(wasPaused ? 'paused' : 'running');
    } catch (error) {
      if (this.stopped) return;
      this.setStatus('error');
      this.callbacks.onError?.(cameraErrorMessage(error));
    }
  }

  private async openStream(): Promise<void> {
    this.releaseStream();
    const targetRatio = this.aspect === '4:3' ? 4 / 3 : 16 / 9;
    const candidates: MediaTrackConstraints[] =
      this.aspect === '4:3'
        ? [
            {
              facingMode: 'user',
              width: { ideal: 960 },
              height: { ideal: 720 },
              aspectRatio: { ideal: 4 / 3 },
              frameRate: { ideal: 30, max: 30 },
            },
            {
              facingMode: 'user',
              width: { ideal: 640 },
              height: { ideal: 480 },
              aspectRatio: { ideal: 4 / 3 },
              frameRate: { ideal: 30, max: 30 },
            },
          ]
        : [
            {
              facingMode: 'user',
              width: { ideal: 1280 },
              height: { ideal: 720 },
              aspectRatio: { ideal: 16 / 9 },
              frameRate: { ideal: 30, max: 30 },
            },
            {
              facingMode: 'user',
              width: { ideal: 640 },
              height: { ideal: 360 },
              aspectRatio: { ideal: 16 / 9 },
              frameRate: { ideal: 30, max: 30 },
            },
          ];

    let lastError: unknown = null;
    for (let index = 0; index < candidates.length; index += 1) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: candidates[index],
        });
        const settings = stream.getVideoTracks()[0]?.getSettings();
        const width = settings?.width ?? 0;
        const height = settings?.height ?? 0;
        const ratioOk =
          width > 0 && height > 0 && Math.abs(width / height - targetRatio) < 0.06;
        if (ratioOk || index === candidates.length - 1) {
          this.stream = stream;
          break;
        }
        for (const track of stream.getTracks()) track.stop();
      } catch (error) {
        lastError = error;
      }
    }
    if (!this.stream) {
      throw lastError instanceof Error
        ? lastError
        : new Error('Не удалось открыть камеру');
    }
    if (this.stopped) {
      this.releaseStream();
      return;
    }
    this.video.srcObject = this.stream;
    this.video.muted = true;
    await this.video.play();
    await this.waitForVideoSize();
  }

  async start(): Promise<void> {
    if (this.status === 'requesting' || this.status === 'loading' || this.status === 'running') {
      return;
    }
    this.stopped = false;
    this.paused = false;
    this.setStatus('requesting');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Браузер не поддерживает камеру. Нужен HTTPS или localhost и современный браузер.',
        );
      }

      await this.openStream();
      if (this.stopped) return;

      this.setStatus('loading');
      const vision = await import('@mediapipe/tasks-vision');
      if (this.stopped) return;

      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_PATH);
      if (this.stopped) return;

      const create = (delegate: 'GPU' | 'CPU') =>
        vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MODEL_PATH,
            delegate,
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });

      let landmarker: PoseLandmarker | null = null;
      try {
        landmarker = await create('GPU');
      } catch {
        landmarker = await create('CPU');
      }
      if (this.stopped) {
        landmarker.close();
        return;
      }

      this.landmarker = landmarker;
      this.connections.splice(
        0,
        this.connections.length,
        ...vision.PoseLandmarker.POSE_CONNECTIONS.map((item) => ({
          start: item.start,
          end: item.end,
        })),
      );
      this.ensureCanvases();
      this.setStatus('running');
      this.lastTimestamp = -1;
      this.lastLumaAt = 0;
      this.fpsWindowStart = performance.now();
      this.fpsFrames = 0;
      this.loop();
    } catch (error) {
      if (this.stopped) return;
      this.releaseStream();
      this.landmarker?.close();
      this.landmarker = null;
      this.setStatus('error');
      const message =
        error instanceof Error && error.message.startsWith('Браузер')
          ? error.message
          : cameraErrorMessage(error);
      this.callbacks.onError?.(message);
    }
  }

  pause(): void {
    if (this.status !== 'running') return;
    this.paused = true;
    this.setStatus('paused');
  }

  resume(): void {
    if (this.status !== 'paused') return;
    this.paused = false;
    this.lastTimestamp = -1;
    this.fpsWindowStart = performance.now();
    this.fpsFrames = 0;
    this.setStatus('running');
  }

  stop(): void {
    this.stopped = true;
    this.paused = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.releaseStream();
    this.landmarker?.close();
    this.landmarker = null;
    this.lastLandmarks = null;
    this.video.srcObject = null;
    this.clearCanvas();
    this.setStatus('idle');
  }

  private setStatus(status: CameraStatus): void {
    this.status = status;
    this.callbacks.onStatus?.(status);
  }

  private releaseStream(): void {
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
  }

  private waitForVideoSize(): Promise<void> {
    if (this.video.videoWidth > 0 && this.video.videoHeight > 0) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        cleanup();
        reject(new Error('Камера не отдала изображение. Попробуйте другое устройство.'));
      }, 5000);
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const cleanup = () => {
        window.clearTimeout(timer);
        this.video.removeEventListener('loadedmetadata', onLoaded);
      };
      this.video.addEventListener('loadedmetadata', onLoaded, { once: true });
    });
  }

  private ensureCanvases(): void {
    if (!this.inferenceCanvas) {
      this.inferenceCanvas = createCanvas();
      this.inferenceCtx = this.inferenceCanvas.getContext('2d', { alpha: false });
    }
    if (!this.analysisCanvas) {
      this.analysisCanvas = createCanvas();
      this.analysisCanvas.width = 64;
      this.analysisCanvas.height = 36;
      this.analysisCtx = this.analysisCanvas.getContext('2d', {
        alpha: false,
        willReadFrequently: true,
      });
    }
  }

  /** Прямоугольник исходного кадра с учётом зума и панорамы. */
  private cropRect(): { sx: number; sy: number; sw: number; sh: number } {
    const videoWidth = this.video.videoWidth || 640;
    const videoHeight = this.video.videoHeight || 480;
    const zoom = clamp(this.zoom, MIN_ZOOM, MAX_ZOOM);
    const sw = videoWidth / zoom;
    const sh = videoHeight / zoom;
    const maxX = (videoWidth - sw) / 2;
    const maxY = (videoHeight - sh) / 2;
    const sx = clamp(
      videoWidth / 2 + this.panX * maxX - sw / 2,
      0,
      Math.max(0, videoWidth - sw),
    );
    const sy = clamp(
      videoHeight / 2 + this.panY * maxY - sh / 2,
      0,
      Math.max(0, videoHeight - sh),
    );
    return { sx, sy, sw, sh };
  }

  private loop = (): void => {
    if (this.stopped) return;
    const now = performance.now();
    const video = this.video;

    if (
      !this.paused &&
      this.landmarker &&
      this.inferenceCanvas &&
      this.inferenceCtx &&
      video.readyState >= 2 &&
      video.videoWidth > 0 &&
      now - this.lastInferenceMs >= MIN_FRAME_INTERVAL_MS
    ) {
      this.lastInferenceMs = now;
      const timestamp = Math.max(now, this.lastTimestamp + 1);
      this.lastTimestamp = timestamp;
      const crop = this.cropRect();
      const inferenceWidth = INFERENCE_WIDTH;
      const inferenceHeight = Math.max(
        240,
        Math.round(inferenceWidth * (video.videoHeight / video.videoWidth)),
      );
      if (
        this.inferenceCanvas.width !== inferenceWidth ||
        this.inferenceCanvas.height !== inferenceHeight
      ) {
        this.inferenceCanvas.width = inferenceWidth;
        this.inferenceCanvas.height = inferenceHeight;
      }
      try {
        if (this.zoom >= 1) {
          this.inferenceCtx.drawImage(
            video,
            crop.sx,
            crop.sy,
            crop.sw,
            crop.sh,
            0,
            0,
            inferenceWidth,
            inferenceHeight,
          );
        } else {
          // Уменьшение: весь кадр с чёрными полями, чтобы человек был
          // меньше и модель видела его с запасом по краям.
          this.inferenceCtx.fillStyle = '#000000';
          this.inferenceCtx.fillRect(0, 0, inferenceWidth, inferenceHeight);
          const innerWidth = inferenceWidth * this.zoom;
          const innerHeight = inferenceHeight * this.zoom;
          this.inferenceCtx.drawImage(
            video,
            0,
            0,
            video.videoWidth,
            video.videoHeight,
            (inferenceWidth - innerWidth) / 2,
            (inferenceHeight - innerHeight) / 2,
            innerWidth,
            innerHeight,
          );
        }
        const result = this.landmarker.detectForVideo(
          this.inferenceCanvas,
          timestamp,
        );
        this.lastLandmarks = result.landmarks[0] ?? null;
        this.fpsFrames += 1;
        if (now - this.fpsWindowStart >= 1000) {
          this.fps = Math.round((this.fpsFrames * 1000) / (now - this.fpsWindowStart));
          this.fpsFrames = 0;
          this.fpsWindowStart = now;
        }
        this.updateLuma(now);
        this.callbacks.onFrame?.({
          tMs: now,
          width: inferenceWidth,
          height: inferenceHeight,
          landmarks: this.lastLandmarks ?? [],
          luma: this.luma,
        });
      } catch {
        // Один сбой инференса не должен ломать сессию: пропускаем кадр.
      }
    }

    this.draw(this.lastLandmarks);
    this.rafId = requestAnimationFrame(this.loop);
  };

  /** Средняя яркость по уменьшенной копии кадра; раз в 500 мс. */
  private updateLuma(now: number): void {
    if (now - this.lastLumaAt < 500) return;
    this.lastLumaAt = now;
    if (!this.analysisCtx || !this.analysisCanvas || !this.inferenceCanvas) return;
    try {
      this.analysisCtx.drawImage(this.video, 0, 0, 64, 36);
      const data = this.analysisCtx.getImageData(0, 0, 64, 36).data;
      let sum = 0;
      for (let index = 0; index < data.length; index += 4) {
        sum +=
          0.2126 * data[index] +
          0.7152 * data[index + 1] +
          0.0722 * data[index + 2];
      }
      this.luma = Math.round(sum / (data.length / 4));
    } catch {
      // getImageData может быть недоступен — освещение просто не обновим.
    }
  }

  private draw(landmarks: NormalizedLandmark[] | null): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === 0 || height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const bitmapWidth = Math.round(width * dpr);
    const bitmapHeight = Math.round(height * dpr);
    if (this.canvas.width !== bitmapWidth || this.canvas.height !== bitmapHeight) {
      this.canvas.width = bitmapWidth;
      this.canvas.height = bitmapHeight;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07171d';
    ctx.fillRect(0, 0, width, height);

    const videoWidth = this.video.videoWidth;
    const videoHeight = this.video.videoHeight;
    if (videoWidth === 0 || videoHeight === 0) return;

    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = videoWidth;
    let sourceHeight = videoHeight;
    let drawWidth: number;
    let drawHeight: number;
    let offsetX: number;
    let offsetY: number;

    if (this.zoom >= 1) {
      // contain: весь кадр (или его зум-область) виден целиком, без обрезки.
      const crop = this.cropRect();
      sourceX = crop.sx;
      sourceY = crop.sy;
      sourceWidth = crop.sw;
      sourceHeight = crop.sh;
      const scale = Math.min(width / crop.sw, height / crop.sh);
      drawWidth = crop.sw * scale;
      drawHeight = crop.sh * scale;
      offsetX = (width - drawWidth) / 2;
      offsetY = (height - drawHeight) / 2;
    } else {
      const scale = Math.min(width / videoWidth, height / videoHeight);
      drawWidth = videoWidth * scale * this.zoom;
      drawHeight = videoHeight * scale * this.zoom;
      offsetX = (width - drawWidth) / 2;
      offsetY = (height - drawHeight) / 2;
    }

    ctx.save();
    if (this.mirrored) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    try {
      ctx.drawImage(
        this.video,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        offsetX,
        offsetY,
        drawWidth,
        drawHeight,
      );
    } catch {
      // Кадр мог ещё не декодироваться — следующий rAF повторит.
    }

    if (landmarks && landmarks.length > 0) {
      const px = (landmark: NormalizedLandmark) => offsetX + landmark.x * drawWidth;
      const py = (landmark: NormalizedLandmark) => offsetY + landmark.y * drawHeight;

      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(74, 210, 195, 0.92)';
      for (const connection of this.connections) {
        const start = landmarks[connection.start];
        const end = landmarks[connection.end];
        if (!start || !end) continue;
        if ((start.visibility ?? 1) < 0.5 || (end.visibility ?? 1) < 0.5) continue;
        ctx.beginPath();
        ctx.moveTo(px(start), py(start));
        ctx.lineTo(px(end), py(end));
        ctx.stroke();
      }

      for (const landmark of landmarks) {
        const visible = (landmark.visibility ?? 1) >= 0.5;
        ctx.beginPath();
        ctx.fillStyle = visible ? '#eafffb' : 'rgba(234, 255, 251, 0.35)';
        ctx.arc(px(landmark), py(landmark), visible ? 4 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private clearCanvas(): void {
    if (!this.ctx) return;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
}
