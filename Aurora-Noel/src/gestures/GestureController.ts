import { GestureClassifier, isOpenPalm, palmCenter, type Point, type Pose } from './classifier';
import { cameraPlatform } from './config';
import { HandTracker, type CameraState } from './HandTracker';
import { clippedTips, handExtent, visiblePoint } from './framing';

type Center = { x: number; y: number };
export interface GestureActions {
  shape: (scatter: boolean) => void;
  turn: (yaw: number, pitch: number) => void;
  focus: (x: number, y: number) => boolean;
  open: () => void;
  reading: () => boolean;
  dismiss: () => void;
  blur: () => void;
  tracking: (active: boolean, palmOpen?: boolean) => void;
  snow: () => void;
  reset: () => void;
  zoom: (factor: number) => number;
  feedback: (gesture: string, text: string) => void;
}
const poseText: Record<Pose, string> = {
  neutral: '已识别手部',
  palm: '张掌 · 星云散开',
  fist: '握拳 · 星树聚合',
  pinch: '捏合 · 聚焦礼物',
  victory: 'V 字 · 切换飘雪',
  thumb: '点赞 · 视角重置',
};

export class GestureController {
  readonly tracker: HandTracker;
  private readonly platform = cameraPlatform(navigator, matchMedia('(pointer: coarse)').matches);
  private readonly desktop = this.platform === 'desktop';
  private classifier = new GestureClassifier(this.desktop ? 'desktop' : 'mobile');
  private previous: Center | null = null;
  private pinched = false;
  private holdSince = -1;
  private missedSince = -1;
  private openedThisHold = false;
  private waitForPinchRelease = false;
  private pairStart = -1;
  private lastPair = -Infinity;
  private zoomGap = 0;
  private actionLatch: Pose | null = null;
  private lastSeen = -Infinity;
  private lastNear = -Infinity;
  private aspect = 0;

  constructor(
    private actions: GestureActions,
    notify: (s: CameraState, reason?: string) => void,
  ) {
    this.tracker = new HandTracker(
      (state, reason) => {
        if (['OFF', 'ERROR', 'DENIED'].includes(state)) {
          this.clearSingle();
          this.clearPair();
          this.actionLatch = null;
          this.lastNear = -Infinity;
          this.aspect = 0;
          actions.tracking(false);
        }
        notify(state, reason);
      },
      (hands, time, aspect) => {
        this.receive(hands, time, aspect);
        actions.tracking(hands.length > 0, hands.length === 1 && this.classifier.pose === 'palm');
      },
      this.platform,
    );
  }

  private clearSingle() {
    this.classifier.clear();
    this.previous = null;
    if (this.pinched) this.actions.blur();
    this.pinched = false;
    this.holdSince = -1;
    this.missedSince = -1;
    this.openedThisHold = false;
  }
  private clearPair() {
    this.pairStart = -1;
    this.lastPair = -Infinity;
    this.zoomGap = 0;
  }

  private receive(hands: Point[][], t: number, aspect: number) {
    if (!hands.length) {
      this.previous = null;
      if (this.pinched && this.missedSince < 0) this.missedSince = this.desktop ? this.lastSeen : t;
      this.classifier.update([], t);
      if (t - this.lastSeen > 450) this.clearSingle();
      if (t - this.lastSeen > 900) this.actionLatch = null;
      if (t - this.lastPair > 260) this.clearPair();
      if (t - this.lastNear < 1500)
        this.actions.feedback('edge', '手部跟踪中断 · 请将指尖移回画面');
      else this.actions.feedback('none', '请将手放入摄像头画面');
      return;
    }
    if (Math.abs(this.aspect - aspect) > 0.1) {
      this.clearSingle();
      this.clearPair();
    }
    this.aspect = aspect;
    const observationGap = t - this.lastSeen;
    this.lastSeen = t;
    const reading = this.actions.reading();
    if (!reading) this.waitForPinchRelease = false;
    if (!reading && hands.length === 2 && hands.every((h) => isOpenPalm(h, aspect))) {
      const [a, b] = hands.map(palmCenter);
      const gap = Math.hypot((a.x - b.x) * aspect, a.y - b.y);
      if (gap > 0.13) {
        if (this.pairStart < 0) {
          this.clearSingle();
          this.actionLatch = null;
          this.pairStart = t;
          this.zoomGap = gap;
        }
        const elapsed = Math.max(0, t - this.lastPair);
        this.lastPair = t;
        if (t - this.pairStart >= 160) {
          const weight = -Math.expm1(-elapsed / 38);
          const smoothed = this.zoomGap + (gap - this.zoomGap) * weight;
          const limit = Math.exp(Math.min(0.22, elapsed / 300));
          const ratio = Math.max(1 / limit, Math.min(limit, smoothed / this.zoomGap));
          const scale = this.actions.zoom(ratio);
          this.zoomGap *= ratio;
          this.actions.feedback('zoom', '双手缩放 · ' + Math.round(scale * 100) + '%');
        } else this.actions.feedback('pair', '双掌就位 · 拉开或靠拢');
        return;
      }
    }
    if (this.pairStart >= 0) {
      if (t - this.lastPair < 260) return;
      this.clearPair();
      this.clearSingle();
    }
    // A second hand may enter while the primary hand pinches. Keep the closest palm identity.
    let hand = hands[0];
    if (hands.length > 1 && this.previous) {
      const prev = this.previous;
      const proximity = (p: Point[]) => {
        const c = palmCenter(p);
        return Math.hypot((c.x - prev.x) * aspect, c.y - prev.y);
      };
      if (proximity(hands[1]) < proximity(hand)) hand = hands[1];
    }
    if ([0, 5, 9, 13, 17].filter((i) => visiblePoint(hand[i])).length < 2) {
      this.clearSingle();
      this.actions.feedback('edge', '指尖靠近画面边缘 · 请稍向中央移动');
      return;
    }
    const near = handExtent(hand) > 0.7;
    if (near) this.lastNear = t;
    const next = palmCenter(hand);
    if (
      this.previous &&
      Math.hypot((next.x - this.previous.x) * aspect, next.y - this.previous.y) > 0.48
    )
      this.clearSingle();
    const { pose, center, changed, aim } = this.classifier.update(hand, t, aspect);
    const prefix = near ? '近距 · ' : '';
    const receipt = pose === 'pinch' ? '捏指 · 已收下祝福签' : '张掌 · 已收下祝福签';
    if (reading) {
      this.previous = center;
      this.pinched = false;
      this.holdSince = -1;
      if (!aim && pose !== 'pinch' && visiblePoint(hand[4]) && visiblePoint(hand[8]))
        this.waitForPinchRelease = false;
      if (changed && (pose === 'palm' || (pose === 'pinch' && aim && !this.waitForPinchRelease))) {
        this.actions.dismiss();
        this.actionLatch = pose;
        this.actions.feedback(pose, prefix + receipt);
      } else {
        this.actions.feedback(pose, prefix + '阅读祝福签 · 张掌或再捏一次返回');
      }
      return;
    }
    if (center && this.previous && !this.pinched) {
      // Moving across two ninths of the camera image turns the tree by one third.
      this.actions.turn((center.x - this.previous.x) * (3 * Math.PI), (center.y - this.previous.y) * 1.65);
    }
    this.previous = center;
    const desktopPinch = this.desktop && pose === 'pinch' && this.actionLatch !== 'pinch';
    const hint = desktopPinch
      ? (this.pinched ? '已选中礼物 · 保持捏合即可拆签' : '已识别捏合 · 正在选取礼物')
      : poseText[pose];
    this.actions.feedback(
      pose,
      pose === 'neutral' && clippedTips(hand)
        ? '指尖靠近画面边缘 · 请稍向中央移动'
        : prefix + ((pose === 'palm' || pose === 'pinch') && this.actionLatch === pose ? receipt : hint),
    );
    if (this.pinched && pose !== 'pinch') {
      this.actions.blur();
      this.pinched = false;
      if (pose === 'palm' || pose === 'fist') return;
    }
    if (!aim && this.pinched && this.missedSince < 0)
      this.missedSince = this.desktop ? t - observationGap : t;
    if (this.pinched && aim && !this.openedThisHold) {
      if (this.missedSince >= 0) {
        const gap = t - this.missedSince;
        this.holdSince = gap <= (this.desktop ? 260 : 150) ? this.holdSince + gap : t;
        this.missedSince = -1;
      } else if (this.desktop) {
        // A slow camera can confirm a hold over several observations. One
        // frame after a long pause must not unwrap a gift on its own.
        this.holdSince += Math.max(0, observationGap - 160);
      }
      if (this.holdSince < 0) this.holdSince = t;
      if (t - this.holdSince >= (this.desktop ? 220 : 250)) {
        this.actions.open();
        this.waitForPinchRelease = true;
        this.openedThisHold = true;
      }
    }
    if (changed && this.actionLatch !== pose) this.actionLatch = null;
    // A desktop pick can miss on the transition frame. Retry while the same
    // confirmed pinch has an aim, and keep the first successful target locked.
    if (pose === 'pinch' && aim && !this.pinched && this.actionLatch !== 'pinch' &&
        (changed || this.desktop)) {
      this.pinched = this.actions.focus(aim.x, aim.y);
      this.holdSince = t;
      this.missedSince = -1;
      this.openedThisHold = false;
    }
    if (!changed || !center) return;
    if (pose === 'fist' || (pose === 'palm' && this.actionLatch !== 'palm'))
      this.actions.shape(pose === 'palm');
    if ((pose === 'victory' || pose === 'thumb') && this.actionLatch !== pose) {
      this.actionLatch = pose;
      if (pose === 'victory') this.actions.snow();
      else this.actions.reset();
    }
  }
}
