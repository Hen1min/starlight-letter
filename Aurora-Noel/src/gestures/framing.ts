import type { Point } from './classifier';

export interface FrameInfo {
  scale: number;
  aspect: number;
}

export function restoreFrame(hands: Point[][], scale: number) {
  if (scale === 1) return hands;
  const margin = (1 - scale) / 2;
  return hands.map((hand) =>
    hand.map((p) => ({ x: (p.x - margin) / scale, y: (p.y - margin) / scale, z: p.z / scale })),
  );
}
export function handExtent(p: Point[]) {
  let left = 1,
    right = 0,
    top = 1,
    bottom = 0;
  for (const point of p) {
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    top = Math.min(top, point.y);
    bottom = Math.max(bottom, point.y);
  }
  return Math.max(right - left, bottom - top);
}
export function visiblePoint(p: Point) {
  return p.x >= -0.018 && p.x <= 1.018 && p.y >= -0.018 && p.y <= 1.018;
}
export function clippedTips(hand: Point[]) {
  return [4, 8, 12, 16, 20].some((i) => !visiblePoint(hand[i]));
}

// Padding leaves space for the detector's rotated landmark ROI around a nearby hand.
// Every returned point is projected back into the camera's original coordinate system.
export class CameraFraming {
  private canvas = document.createElement('canvas');
  private context = this.canvas.getContext('2d', { alpha: false });
  private scale: number;
  private misses = 0;
  private smallFrames = 0;
  private aspect = 0;
  private initialScale: number;
  constructor(initialScale = 0.76) {
    this.initialScale = initialScale;
    this.scale = initialScale;
  }
  observe(hands: Point[][]) {
    if (!hands.length) {
      this.smallFrames = 0;
      if (++this.misses >= 8) {
        this.scale = this.scale === 1 ? 0.72 : 1;
        this.misses = 0;
      }
      return;
    }
    this.misses = 0;
    const size = Math.max(...hands.map(handExtent));
    if (
      size > 0.57 ||
      hands.some((h) => h.some((p) => p.x < 0.06 || p.x > 0.94 || p.y < 0.06 || p.y > 0.94))
    ) {
      this.scale = 0.72;
      this.smallFrames = 0;
    } else if (size < 0.44) {
      if (++this.smallFrames >= 8) this.scale = 1;
    } else this.smallFrames = 0;
  }
  sample(video: HTMLVideoElement, maxEdge: number) {
    const w = video.videoWidth,
      h = video.videoHeight;
    if (!this.context || !w || !h)
      return { source: video, scale: 1, aspect: w && h ? w / h : 4 / 3 };
    if (this.aspect && Math.abs(this.aspect - w / h) > 0.02) {
      this.scale = this.initialScale;
      this.misses = this.smallFrames = 0;
    }
    this.aspect = w / h;
    const resize = Math.min(1, maxEdge / Math.max(w, h));
    const width = Math.max(2, Math.round(w * resize)),
      height = Math.max(2, Math.round(h * resize));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.context.fillStyle = '#55595b';
    this.context.fillRect(0, 0, width, height);
    const margin = (1 - this.scale) / 2;
    this.context.drawImage(
      video,
      width * margin,
      height * margin,
      width * this.scale,
      height * this.scale,
    );
    return { source: this.canvas, scale: this.scale, aspect: w / h };
  }
}
