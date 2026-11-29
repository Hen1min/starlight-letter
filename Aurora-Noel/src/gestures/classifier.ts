import { visiblePoint } from './framing.ts';
import { recognition as cfg } from './config.ts';
export interface Point {
  x: number;
  y: number;
  z: number;
}
export type Pose = 'palm' | 'fist' | 'pinch' | 'victory' | 'thumb' | 'neutral';
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 0.45);
// At desktop distances a few noisy depth estimates can split one cluster of fingertips.
const webcamTipDistance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * .22);
export function palmCenter(p: Point[]) {
  return {
    x: 1 - (p[0].x + p[5].x + p[9].x + p[17].x) / 4,
    y: (p[0].y + p[5].y + p[9].y + p[17].y) / 4,
  };
}
function normalized(raw: Point[], aspect: number) {
  return raw.map((p) => ({ x: p.x * aspect, y: p.y, z: p.z * aspect }));
}
function fingerRatios(p: Point[]) {
  return [5, 9, 13, 17].map(
    (i) => distance(p[i + 3], p[0]) / Math.max(0.001, distance(p[i + 1], p[0])),
  );
}
export function isOpenPalm(hand: Point[], aspect: number) {
  const p = normalized(hand, aspect);
  return (
    visiblePoint(hand[4]) &&
    fingerRatios(p).filter((r, i) => visiblePoint(hand[8 + 4 * i]) && r > cfg.extendedRatio)
      .length >= 3 &&
    distance(p[4], p[8]) > 0.38 * distance(p[5], p[17])
  );
}
// A tripod pinch has clustered fingertips held in front of the palm. A closed fist
// can have equally small tip gaps, but its index and middle knuckles fold farther.
export function tripodPinch(
  thumbIndex: number,
  thumbMiddle: number,
  indexMiddle: number,
  thumbReach: number,
  indexRatio: number,
  middleRatio: number,
  held: boolean,
) {
  const slack = held ? 0.065 : 0;
  return (
    thumbIndex < 0.31 + slack &&
    thumbMiddle < 0.46 + slack &&
    indexMiddle < 0.44 + slack &&
    thumbReach > 0.31 - slack &&
    indexRatio > 0.81 - slack / 2 &&
    middleRatio > 0.76 - slack / 2
  );
}
export class GestureClassifier {
  private readonly desktop: boolean;
  constructor(profile: 'mobile' | 'desktop' = 'mobile') {
    this.desktop = profile === 'desktop';
  }
  private points: Point[] = [];
  private candidate: Pose = 'neutral';
  pose: Pose = 'neutral';
  private since = 0;
  private changed = -Infinity;
  private pinch = false;
  private lastSeen = -Infinity;
  private center: { x: number; y: number } | null = null;
  clear() {
    this.points = [];
    this.center = null;
    this.pose = this.candidate = 'neutral';
    this.pinch = false;
    this.lastSeen = this.changed = -Infinity;
  }
  update(raw: Point[], time: number, aspect = 1) {
    if (raw.length !== 21) {
      this.center = null;
      if (time - this.lastSeen >= cfg.lostMs) this.clear();
      return { pose: this.pose, center: null, changed: false };
    }
    // All distances use image-height units, so camera aspect does not bias horizontal fingers.
    const elapsed = Math.max(0, time - this.lastSeen);
    const center = palmCenter(raw);
    if (this.center) {
      const travel = Math.hypot((center.x - this.center.x) * aspect, center.y - this.center.y);
      // Average four palm joints, then damp tremor more than deliberate movement.
      const speed = Math.min(1, travel / (Math.max(8, elapsed) * 0.00065));
      // Ignore motion within a few thousandths of the frame height. The soft
      // edge preserves slow deliberate moves without snapping on entry or exit.
      const radius = 0.0027 * Math.max(0, 1 - travel / 0.06);
      const outside = Math.max(0, 1 - radius / Math.max(travel, 0.000001));
      const weight = outside * -Math.expm1(-elapsed / (70 - 58 * speed));
      center.x = this.center.x + (center.x - this.center.x) * weight;
      center.y = this.center.y + (center.y - this.center.y) * weight;
    }
    this.center = center;
    const next = normalized(raw, aspect);
    if (!this.points.length) this.points = next;
    else {
      // Keep the smoothing interval consistent when rendering or inference delivers fewer frames.
      const weight = -Math.expm1(-elapsed / cfg.poseSmoothingMs);
      this.points.forEach((p, i) => {
        p.x += (next[i].x - p.x) * weight;
        p.y += (next[i].y - p.y) * weight;
        p.z += (next[i].z - p.z) * weight;
      });
    }
    this.lastSeen = time;
    const p = this.points,
      size = Math.max(0.001, distance(p[5], p[17]), distance(p[0], p[9]) * 0.85);
    const pinchGap = distance(p[4], p[8]) / size;
    const tipDistance = this.desktop ? webcamTipDistance : distance;
    const clusterGap = this.desktop ? tipDistance(p[4], p[8]) / size : pinchGap;
    const ratio = fingerRatios(p),
      straight = ratio.filter(
        (r, i) => visiblePoint(raw[8 + 4 * i]) && r > cfg.extendedRatio,
      ).length,
      curled = ratio.filter((r, i) => visiblePoint(raw[8 + 4 * i]) && r < cfg.foldedRatio).length;
    const thumbUp =
      [3, 4, 5].every((i) => visiblePoint(raw[i])) &&
      curled >= 3 &&
      p[5].y - p[4].y > 0.5 * size &&
      p[3].y - p[4].y > 0.14 * size &&
      distance(p[4], p[5]) > 0.7 * size;
    const victory =
      [8, 12, 16, 20].every((i) => visiblePoint(raw[i])) &&
      ratio[0] > cfg.extendedRatio &&
      ratio[1] > cfg.extendedRatio &&
      ratio[2] < cfg.foldedRatio &&
      ratio[3] < cfg.foldedRatio &&
      distance(p[8], p[12]) > 0.3 * size;
    const tripod =
      [4, 8, 12].every((i) => visiblePoint(raw[i])) &&
      tripodPinch(
        clusterGap,
        tipDistance(p[4], p[12]) / size,
        tipDistance(p[8], p[12]) / size,
        distance(p[4], p[9]) / size,
        ratio[0],
        ratio[1],
        this.pinch,
      );
    // Five gathered tips form a single point in front of the knuckles. In a fist
    // the tips curl back down towards the wrist, even if the thumb touches them.
    const allTips = [4, 8, 12, 16, 20];
    const slack = this.pinch ? 0.06 : 0;
    const tipCenter = { x: 0, y: 0, z: 0 };
    for (const i of allTips) {
      tipCenter.x += p[i].x / 5;
      tipCenter.y += p[i].y / 5;
      tipCenter.z += p[i].z / 5;
    }
    const gathered =
      allTips.every(i => visiblePoint(raw[i]) && tipDistance(p[i], tipCenter) < (0.34 + slack) * size) &&
      clusterGap < 0.49 + slack &&
      distance(tipCenter, p[0]) > (0.97 - slack) * distance(p[9], p[0]) &&
      distance(tipCenter, p[9]) > (0.29 - slack) * size &&
      ratio.filter(r => r > 0.84 - slack / 2).length >= 2;
    // Webcam depth can drift when a small thumb overlaps the index fingertip.
    // Accept projected contact only when the index still reaches beyond its knuckle.
    const webcamContact = this.desktop && visiblePoint(raw[4]) && visiblePoint(raw[8]) &&
      !thumbUp && !victory &&
      Math.hypot(p[4].x - p[8].x, p[4].y - p[8].y) / size < (this.pinch ? .49 : .36) &&
      pinchGap < (this.pinch ? .68 : .57) &&
      distance(p[8], p[0]) > distance(p[5], p[0]) + .08 * size &&
      ratio[0] > .80;
    this.pinch =
      gathered || tripod || webcamContact ||
      (visiblePoint(raw[4]) &&
        visiblePoint(raw[8]) &&
        pinchGap < (this.pinch ? cfg.pinchOff : cfg.pinchOn) &&
        curled < 4 &&
        (straight > 0 || [8, 12, 16, 20].every((i) => visiblePoint(raw[i]))));
    let pose: Pose = 'neutral';
    if (gathered || tripod) pose = 'pinch';
    else if (thumbUp) pose = 'thumb';
    else if (victory) pose = 'victory';
    else if (this.pinch) pose = 'pinch';
    else if (
      visiblePoint(raw[4]) &&
      [8, 12, 16, 20].every((i) => visiblePoint(raw[i])) &&
      curled >= 3
    )
      pose = 'fist';
    else if (straight >= 3) pose = 'palm';
    if (pose !== this.candidate) {
      this.candidate = pose;
      this.since = time;
    }
    const pinchTransition = pose === 'pinch' || this.pose === 'pinch';
    const pinchConfirm = this.desktop ? (pose === 'pinch' ? 80 : 170) : 90;
    const confirm =
      pose === 'thumb' || pose === 'victory' ? 470 : pinchTransition ? pinchConfirm : cfg.confirmMs;
    const changed =
      pose !== this.pose &&
      time - this.since >= confirm &&
      time - this.changed >= (pinchTransition ? 95 : cfg.cooldownMs);
    if (changed) {
      this.pose = pose;
      this.changed = time;
    }
    const tips = gathered ? allTips : tripod ? [4, 8, 12] : [4, 8];
    const aim = this.pinch
      ? {
          x: 1 - tips.reduce((sum, i) => sum + raw[i].x, 0) / tips.length,
          y: tips.reduce((sum, i) => sum + raw[i].y, 0) / tips.length,
        }
      : null;
    return { pose: this.pose, center, changed, aim };
  }
}
