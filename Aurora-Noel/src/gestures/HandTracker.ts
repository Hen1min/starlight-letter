import type { HandLandmarker } from '@mediapipe/tasks-vision';
import type { Point } from './classifier';
import { recognition, modelOptions, type CameraPlatform } from './config';
import { CameraFraming, restoreFrame, type FrameInfo } from './framing';
export type CameraState =
  | 'OFF'
  | 'REQUESTING'
  | 'LOADING_MODEL'
  | 'INITIALIZING'
  | 'READY'
  | 'TRACKING'
  | 'NO_HAND'
  | 'DENIED'
  | 'ERROR';
type Result = (hands: Point[][], t: number, aspect: number) => void;

export class HandTracker {
  state: CameraState = 'OFF';
  private token = 0;
  private stream?: MediaStream;
  private video?: HTMLVideoElement;
  private worker?: Worker;
  private detector?: HandLandmarker;
  private modelContext?: WebGLRenderingContext;
  private timer = 0;
  private animationFrame = 0;
  private videoCallback?: number;
  private lastVideoCallback = -Infinity;
  private latestMediaTime = -1;
  private nextSample = 0;
  private mainCost = 12;
  private deadline = 0;
  private startupDeadline = 0;
  private busy = false;
  private previous = -1;
  private width = 640;
  private framing?: CameraFraming;
  private switchBackend?: () => void;
  private usingMain = false;
  private get appleMobile() { return this.platform === 'ios'; }
  private orientation = matchMedia('(orientation: portrait)');
  private captureGeometry(portrait = this.orientation.matches) {
    return {
      width: { ideal: portrait ? 720 : 960 },
      height: { ideal: portrait ? 960 : 720 },
      aspectRatio: { ideal: portrait ? 3 / 4 : 4 / 3 },
    };
  }
  private onRotate = () => {
    const track = this.stream?.getVideoTracks()[0];
    if (track) void track.applyConstraints({ ...track.getConstraints(), ...this.captureGeometry() }).catch(() => {
      // The displayed video dimensions still drive inference on fixed-format cameras.
    });
  };
  constructor(
    private onState: (s: CameraState, reason?: string) => void,
    private onResult: Result,
    private readonly platform: CameraPlatform,
  ) {}
  private set(s: CameraState, msg?: string) {
    if (s !== this.state || msg) {
      this.state = s;
      this.onState(s, msg);
    }
  }
  async start() {
    if (['REQUESTING', 'LOADING_MODEL', 'INITIALIZING', 'READY', 'NO_HAND', 'TRACKING'].includes(this.state)) return;
    const token = ++this.token;
    this.set('REQUESTING');
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error('此浏览器无法使用摄像头，请使用 HTTPS 或本机地址');
      const desktop = this.platform === 'desktop';
      const touch = !desktop && matchMedia('(pointer: coarse)').matches;
      const portrait = this.orientation.matches;
      this.width = desktop ? 960 : this.appleMobile ? 384 : touch || innerWidth < 720 ? 540 : 640;
      this.framing = new CameraFraming(desktop || this.appleMobile ? 1 : 0.76);
      const videoConstraints: MediaTrackConstraints & {
        resizeMode?: ConstrainDOMString;
        focusMode?: ConstrainDOMString;
      } = {
        facingMode: { ideal: 'user' },
        ...(desktop ? { width: { ideal: 1280 }, height: { ideal: 720 } }
          : touch ? this.captureGeometry(portrait) : { width: { ideal: this.width } }),
        frameRate: { ideal: 30, max: 30 },
        resizeMode: { ideal: 'none' },
        focusMode: { ideal: 'continuous' },
      };
      const video = document.createElement('video');
      video.autoplay = true;
      video.playsInline = true;
      video.setAttribute('webkit-playsinline', '');
      video.defaultMuted = true;
      video.muted = true;
      video.preload = 'auto';
      video.style.cssText =
        'position:fixed;left:0;top:0;width:160px;height:120px;opacity:.01;pointer-events:none;transform:translate3d(0,0,0)';
      video.setAttribute('aria-hidden', 'true');
      video.tabIndex = -1;
      document.body.append(video);
      this.video = video;
      const stream = await this.connectVideo(video, videoConstraints, token);
      if (!stream || token !== this.token) return;
      if (touch && !this.appleMobile) {
        this.orientation.addEventListener('change', this.onRotate);
        if (this.orientation.matches !== portrait) this.onRotate();
      }
      stream.getVideoTracks()[0].onended = () => this.fail(token, '摄像头已断开');
      document.addEventListener('visibilitychange', this.resumeVideo);
      if (this.appleMobile) {
        this.ready(token);
        return;
      }
      if (
        typeof Worker !== 'undefined' &&
        typeof createImageBitmap === 'function' &&
        typeof OffscreenCanvas !== 'undefined'
      ) {
        try {
          const tablet = touch && Math.min(innerWidth, innerHeight) >= 600;
          this.startWorker(token, this.platform === 'android' && tablet ? 'GPU' : 'CPU');
          return;
        } catch {
          /* Use the local main-thread backend below. */
        }
      }
      await this.startMain(token);
    } catch (e) {
      if (token !== this.token) return;
      const err = e as Error,
        denied = err.name === 'NotAllowedError' || err.name === 'SecurityError';
      this.release();
      this.set(
        denied ? 'DENIED' : 'ERROR',
        denied
          ? '摄像头权限未开启，可继续使用鼠标或触屏'
          : err.name === 'NotFoundError'
            ? '未找到摄像头，可继续使用鼠标或触屏'
            : err.name === 'NotReadableError'
              ? '摄像头正被占用，请关闭其他拍摄应用'
              : err.message,
      );
    }
  }
  private async connectVideo(video: HTMLVideoElement, constraints: MediaTrackConstraints, token: number) {
    // Ask iOS for the native front-camera format first. The decoded frame, not the
    // requested orientation or track settings, determines the inference geometry.
    const front = { facingMode: { ideal: 'user' } };
    const formats = this.appleMobile
      ? [front, { ...front, width: { ideal: 640 }, height: { ideal: 480 } }]
      : [constraints];
    for (const format of formats) {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: format, audio: false });
      } catch (error) {
        if (token !== this.token) return;
        if ((error as Error).name === 'OverconstrainedError' && format !== formats[formats.length - 1]) continue;
        throw error;
      }
      if (token !== this.token) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      if (this.state === 'REQUESTING') {
        this.set('LOADING_MODEL');
        this.watchStartup(token, 75000, '手势模型启动超时，请重新开启');
      }
      if (this.appleMobile && !this.detector) {
        // Finish WASM initialization before starting the inline camera compositor.
        await this.loadMain(token);
        if (token !== this.token) return;
      }
      video.srcObject = stream;
      if (!this.appleMobile) {
        await video.play();
        return stream;
      }
      // WebKit may settle play() late. Wait for decoded pixels in the element.
      void video.play().catch(() => { /* Inline autoplay can still start on loadeddata. */ });
      const started = performance.now();
      while (performance.now() - started < 3000) {
        if (token !== this.token) return;
        if (!video.paused && video.readyState >= 2 && Math.min(video.videoWidth, video.videoHeight) >= 180)
          return stream;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      if (token !== this.token) return;
      stream.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      this.stream = undefined;
    }
    throw Error('摄像头已连接，但没有收到可用画面，请重新开启手势');
  }
  private resumeVideo = () => {
    const video = this.video;
    if (document.hidden || !video || !this.stream?.active) return;
    if (this.appleMobile) {
      // An active track can keep painting a frozen frame after tab or screen unlock.
      video.srcObject = null;
      video.srcObject = this.stream;
    }
    if (!this.appleMobile && !video.paused) return;
    const token = this.token;
    void video.play().catch(() => this.fail(token, '摄像头已暂停，请重新开启'));
  };
  private startWorker(token: number, delegate: 'CPU' | 'GPU') {
    const worker = new Worker(
      new URL(import.meta.env.BASE_URL + 'hand-worker.js?v=4', location.href),
    );
    this.worker = worker;
    const fallback = () => {
      if (this.worker !== worker || token !== this.token) return;
      this.cancelFrames();
      worker.terminate();
      this.worker = undefined;
      this.busy = false;
      clearTimeout(this.deadline);
      if (delegate === 'GPU') {
        try {
          this.startWorker(token, 'CPU');
          return;
        } catch {
          // A fresh worker isolates the CPU model from a failed GPU graph.
        }
      }
      void this.startMain(token).catch((error: Error) =>
        this.fail(token, error.message || '本地手势模型未能启动，请重试'),
      );
    };
    this.switchBackend = fallback;
    worker.onerror = (e) => {
      e.preventDefault();
      fallback();
    };
    worker.onmessage = ({ data }) => {
      if (token !== this.token || this.worker !== worker) return;
      if (data.type === 'runtime') {
        if (this.state === 'LOADING_MODEL') this.set('INITIALIZING');
      } else if (data.type === 'ready') {
        clearTimeout(this.deadline);
        this.ready(token);
      } else if (data.type === 'result') {
        this.busy = false;
        clearTimeout(this.deadline);
        this.result(data.hands, data.time, data.frameInfo);
        // Sample the newest presented frame immediately if inference spanned a camera tick.
        if (this.latestMediaTime >= 0 && performance.now() - this.lastVideoCallback < 160)
          void this.frame(token, this.latestMediaTime);
      } else fallback();
    };
    this.deadline = window.setTimeout(fallback, 24000);
    worker.postMessage({ type: 'start', options: modelOptions, delegate, reportRuntime: true });
  }
  private async startMain(token: number) {
    await this.loadMain(token);
    if (token === this.token) this.ready(token);
  }
  private async loadMain(token: number) {
    this.usingMain = true;
    const { HandLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
    if (token !== this.token) return;
    const files = await FilesetResolver.forVisionTasks(
      new URL(import.meta.env.BASE_URL + 'wasm', location.href).href,
    );
    if (token !== this.token) return;
    if (this.state === 'LOADING_MODEL') this.set('INITIALIZING');
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) throw Error('手势识别需要浏览器图形加速，当前可使用触屏或鼠标');
    let detector: HandLandmarker;
    try {
      detector = await HandLandmarker.createFromOptions(files, {
        canvas,
        baseOptions: {
          modelAssetPath: import.meta.env.BASE_URL + 'models/hand_landmarker.task',
          delegate: 'CPU',
        },
        ...modelOptions,
        ...(this.appleMobile && {
          minHandDetectionConfidence: 0.35,
          minHandPresenceConfidence: 0.35,
          minTrackingConfidence: 0.35,
        }),
        runningMode: 'VIDEO',
      });
    } catch (error) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      throw error;
    }
    if (token !== this.token) {
      try {
        detector.close();
      } finally {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      return;
    }
    this.modelContext = gl;
    this.detector = detector;
  }
  private watchStartup(token: number, duration: number, message: string) {
    clearTimeout(this.startupDeadline);
    this.startupDeadline = window.setTimeout(() => {
      if (token !== this.token) return;
      if (document.hidden) this.watchStartup(token, duration, message);
      else this.fail(token, message);
    }, duration);
  }
  private ready(token: number) {
    this.watchStartup(token, 20000, '没有收到可识别的摄像头画面，请重新开启');
    this.set('READY');
    this.cancelFrames();
    const video = this.video!;
    if (this.appleMobile) {
      // A live iOS camera can deliver different pixels with identical mediaTime and
      // currentTime. Sample decoded frames on the display clock, as in gesture tarot.
      const tick = () => {
        if (token !== this.token) return;
        this.animationFrame = requestAnimationFrame(tick);
        if (video.videoWidth && video.videoHeight) void this.frame(token);
      };
      this.animationFrame = requestAnimationFrame(tick);
      return;
    }
    const supportsCallbacks = typeof video.requestVideoFrameCallback === 'function';
    if (supportsCallbacks) {
      this.lastVideoCallback = performance.now();
      const onVideoFrame: VideoFrameRequestCallback = (now, metadata) => {
        if (token !== this.token) return;
        this.lastVideoCallback = now;
        this.latestMediaTime = metadata.mediaTime;
        this.videoCallback = video.requestVideoFrameCallback(onVideoFrame);
        void this.frame(token, metadata.mediaTime);
      };
      this.videoCallback = video.requestVideoFrameCallback(onVideoFrame);
    }
    // Some mobile browsers suspend callbacks for an obscured inline video.
    const poll = () => {
      if (token !== this.token) return;
      const videoClockActive =
        supportsCallbacks && performance.now() - this.lastVideoCallback < 160;
      if (!videoClockActive && !document.hidden) void this.frame(token, video.currentTime);
      this.timer = window.setTimeout(
        poll,
        document.hidden ? 400 : videoClockActive ? 160 : 1000 / recognition.fps,
      );
    };
    poll();
  }
  private cancelFrames() {
    cancelAnimationFrame(this.animationFrame);
    clearTimeout(this.timer);
    if (this.videoCallback !== undefined) this.video?.cancelVideoFrameCallback(this.videoCallback);
    this.videoCallback = undefined;
    this.lastVideoCallback = -Infinity;
    this.latestMediaTime = -1;
    this.nextSample = 0;
  }
  private async frame(token: number, mediaTime?: number) {
    const v = this.video,
      t = performance.now();
    if (
      token !== this.token ||
      !v ||
      v.readyState < 2 ||
      this.busy ||
      document.hidden ||
      (mediaTime !== undefined && mediaTime === this.previous) ||
      t + 1 < this.nextSample
    )
      return;
    const interval = this.usingMain
      ? Math.max(1000 / (this.appleMobile ? 15 : 24), this.mainCost * 2)
      : 1000 / recognition.fps;
    this.nextSample = Math.max(t - interval / 2, this.nextSample) + interval;
    if (mediaTime !== undefined) this.previous = mediaTime;
    this.busy = true;
    try {
      const frame = this.framing!.sample(v, this.width);
      const info: FrameInfo = { scale: frame.scale, aspect: frame.aspect };
      if (this.worker) {
        const worker = this.worker,
          image = await createImageBitmap(frame.source);
        if (token !== this.token || worker !== this.worker) {
          image.close();
          return;
        }
        this.deadline = window.setTimeout(() => this.switchBackend?.(), 8000);
        worker.postMessage({ type: 'frame', frame: image, time: t, frameInfo: info }, [image]);
      } else if (this.detector) {
        const result = this.detector.detectForVideo(frame.source, t);
        this.mainCost += (Math.min(120, performance.now() - t) - this.mainCost) * 0.2;
        this.busy = false;
        this.result(result.landmarks, t, info);
      } else this.busy = false;
    } catch (error) {
      if (token !== this.token) return;
      if (this.worker && this.switchBackend) this.switchBackend();
      else {
        console.warn(
          'Local hand inference failed:',
          error instanceof Error ? error.message : String(error),
        );
        this.fail(token, '浏览器无法处理摄像头画面，可继续触控或更换系统浏览器');
      }
    }
  }
  private result(points: Point[][], t: number, info: FrameInfo) {
    const video = this.video;
    if (video?.videoHeight && Math.abs(video.videoWidth / video.videoHeight - info.aspect) > 0.02) return;
    if (this.startupDeadline) {
      clearTimeout(this.startupDeadline);
      this.startupDeadline = 0;
    }
    const hands = restoreFrame(points, info.scale).filter((p) => p.length === 21);
    this.framing?.observe(hands);
    this.set(hands.length ? 'TRACKING' : 'NO_HAND');
    this.onResult(hands, t, info.aspect);
  }
  lowerResolution() {
    if (this.stream) this.width = Math.min(this.width, this.platform === 'desktop' ? 640 : 448);
  }
  private fail(token: number, msg: string) {
    if (token === this.token) {
      this.release();
      this.set('ERROR', msg);
    }
  }
  private release() {
    clearTimeout(this.startupDeadline);
    this.startupDeadline = 0;
    this.token++;
    this.framing = undefined;
    this.switchBackend = undefined;
    this.orientation.removeEventListener('change', this.onRotate);
    document.removeEventListener('visibilitychange', this.resumeVideo);
    this.cancelFrames();
    clearTimeout(this.deadline);
    this.worker?.terminate();
    this.worker = undefined;
    this.stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    this.stream = undefined;
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video.remove();
      this.video = undefined;
    }
    try {
      this.detector?.close();
    } catch {
      // A lost graphics context can already have disposed the task's GL resources.
    }
    this.detector = undefined;
    this.modelContext?.getExtension('WEBGL_lose_context')?.loseContext();
    this.modelContext = undefined;
    this.previous = -1;
    this.busy = false;
    this.usingMain = false;
    this.mainCost = 12;
  }
  stop() {
    this.release();
    this.set('OFF');
  }
}
